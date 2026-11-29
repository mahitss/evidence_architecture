# Production Deployment Runbook (Solo Founder Edition)

- **Document Path:** `docs/24-setup/DEPLOYMENT_RUNBOOK.md`
- **Target Architecture:** Single VPS (Ubuntu 24.04 LTS) + `systemd` + Nginx + Cloudflare (`ADR-020`, `ADR-021`)
- **Audience:** Solo founder / Product Owner deploying for the first time
- **PRE-REQUISITE GATE:** **DO NOT DEPLOY OR PUBLISH ANY CASE** until external media/First Amendment legal counsel has signed off on the disclaimer template, correction workflow, and Case 001 (`docs/22-progress/LEGAL_REVIEW_BRIEF.md` & `docs/22-progress/DEPLOYMENT_CHECKLIST.md`).
- **Templates Referenced:** All 7 production config templates live in `docs/24-setup/templates/` (containing placeholders only — replace every `CHANGE_ME_*` value before starting services).

---

## 1. Prerequisites

Before touching a server, acquire the following accounts and assets (total 6-month infrastructure cost: **~$72–$81** on Hetzner Cloud, well inside the `$300–$500` budget):

| Item | Recommended Provider | Approximate Cost | Notes |
|---|---|---|---|
| **Domain Name** | Cloudflare Registrar (at-cost) or Namecheap | ~$10–$14 / year | Buying directly on Cloudflare Registrar avoids nameserver transfer delays. Placeholder used below: `example-casefiles.org`. |
| **Cloudflare Account** | Cloudflare **Free** Plan (`dash.cloudflare.com`) | $0 / month | Provides DNS, orange-cloud proxy, Origin CA cert, Edge TLS, WAF (5 free custom rules), and `CF-IPCountry` header. |
| **Linux VPS Hosting** | **Hetzner Cloud US** (`CPX21`: 3 vCPU, 4 GB RAM, 80 GB NVMe, Ashburn `ash` or Hillsboro `hil`) — or **DigitalOcean** (4 GB RAM Droplet, `nyc3`/`sfo3`) | ~$9–$10/mo (Hetzner) or ~$24/mo (DO) | See `ADR-020` hosting matrix. Create an SSH Ed25519 key pair on your laptop first (`ssh-keygen -t ed25519 -C "po@casefiles"`). |
| **Off-Site Backup Bucket** | **Cloudflare R2** (10 GB/mo free, $0 egress) or **Backblaze B2** | $0–$1.50 / month | Create a **private** bucket named e.g. `casefiles-prod-backups` with an API token scoped to that bucket only. |
| **Uptime Monitoring** | **UptimeRobot** Free Tier (`uptimerobot.com`) | $0 / month | 5-minute HTTP(S) check on `https://api.<domain>/health` with email alert. |
| **Payment Method** | Credit/debit card with international billing enabled | — | Required for VPS, domain, and R2/B2 verification. |

---

## 2. Provision Server

### 2.1 Create the VPS & Cloud Firewall (Cloudflare + SSH Only)

**Option A — Hetzner Cloud CLI (`hcloud`) or Web Console:**
```bash
# 1. Upload your SSH public key
hcloud ssh-key create --name po-laptop --public-key-from-file ~/.ssh/id_ed25519.pub

# 2. Create the Cloud Firewall (enforce ADR-021: ONLY founder SSH + Cloudflare 80/443)
# Save the JSON rules from ADR-021 (replacing CHANGE_ME_FOUNDER_IP/32 with your IP from `curl ifconfig.me`)
# Or create in Hetzner Cloud Console -> Firewalls -> Create Firewall:
#   - Inbound TCP 22   from <YOUR_IP>/32
#   - Inbound TCP 80   from the 15 IPv4 + 7 IPv6 Cloudflare CIDRs in ADR-021
#   - Inbound TCP 443  from the 15 IPv4 + 7 IPv6 Cloudflare CIDRs in ADR-021
#   - All other inbound ports: DROP (default)

# 3. Provision Ubuntu 24.04 LTS server in US-East (Ashburn)
hcloud server create \
  --name casefiles-prod-01 \
  --type cpx21 \
  --image ubuntu-24.04 \
  --location ash \
  --ssh-key po-laptop \
  --firewall casefiles-prod-cloudflare-only
```

**Option B — DigitalOcean (`doctl` or Web Console):**
```bash
doctl compute droplet create casefiles-prod-01 \
  --region nyc3 \
  --image ubuntu-24-04-x64 \
  --size s-2vcpu-4gb \
  --ssh-keys <YOUR_SSH_KEY_FINGERPRINT>
# Then attach a DigitalOcean Cloud Firewall allowing ONLY TCP 22 (your IP) + TCP 80/443 (Cloudflare CIDRs from ADR-021).
```

### 2.2 Initial OS Hardening, Swap, Service User & Host Firewall (UFW)

SSH into the new VPS as `root`:
```bash
ssh root@<VPS_PUBLIC_IP>
```

Run baseline hardening:
```bash
# Update packages & enable unattended security updates
apt-get update && apt-get upgrade -y
apt-get install -y \
  curl wget git ufw fail2ban unattended-upgrades \
  build-essential pkg-config libssl-dev ca-certificates gnupg lsb-release \
  nginx apache2-utils rclone age \
  tesseract-ocr tesseract-ocr-eng poppler-utils

dpkg-reconfigure -f noninteractive unattended-upgrades

# Create 2 GB swap file (prevents OOM during Rust release builds or OCR spikes)
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Create dedicated non-root system user & directories
useradd --system --create-home --home-dir /opt/casefiles --shell /usr/sbin/nologin casefiles
mkdir -p /opt/casefiles/{bin,src,web/mobile-web,web/admin-web}
mkdir -p /etc/casefiles
mkdir -p /var/lib/casefiles/evidence
mkdir -p /var/backups/casefiles
chown -R casefiles:casefiles /opt/casefiles /var/lib/casefiles /var/backups/casefiles
chmod 750 /etc/casefiles /var/lib/casefiles/evidence /var/backups/casefiles

# Harden SSH (key-only login, no password auth)
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin prohibit-password/' /etc/ssh/sshd_config
systemctl restart ssh

# Enable fail2ban for SSH
systemctl enable --now fail2ban

# Defense-in-depth host firewall (UFW mirrors Cloud Firewall: SSH + Cloudflare 80/443 only)
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
for cidr in $(curl -fsSL https://www.cloudflare.com/ips-v4) $(curl -fsSL https://www.cloudflare.com/ips-v6); do
  ufw allow proto tcp from "$cidr" to any port 80,443 comment 'Cloudflare'
done
ufw --force enable
ufw status numbered
```

### 2.3 Install Exact Project Runtimes & Data Services

All versions match the verified CI & toolchain baseline (`go 1.27.4`, `rust 1.100.0`, `node 22`, `postgres 16` on Ubuntu 24.04 LTS per `ADR-020`, `redis 7`, `meilisearch 1.12.8`, `tesseract-ocr`, `poppler-utils`):

```bash
# --- 1. Go 1.27.4 ---
GO_VER="1.27.4"
curl -fsSL "https://go.dev/dl/go${GO_VER}.linux-amd64.tar.gz" -o /tmp/go.tar.gz
rm -rf /usr/local/go && tar -C /usr/local -xzf /tmp/go.tar.gz && rm /tmp/go.tar.gz
echo 'export PATH=/usr/local/go/bin:$PATH' > /etc/profile.d/go.sh
source /etc/profile.d/go.sh
go version

# --- 2. Rust 1.100.0 (via rustup, installed for build user) ---
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain 1.100.0
source "$HOME/.cargo/env"
rustc --version && cargo --version

# --- 3. Node.js 22 LTS (for building mobile-web & admin-web static bundles) ---
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
node --version && npm --version

# --- 4. PostgreSQL 16 (default Ubuntu 24.04 LTS package) ---
apt-get update && apt-get install -y postgresql postgresql-client
PG_VER="$(/usr/lib/postgresql/16/bin/postgres --version)"
echo "$PG_VER"
if [[ "$PG_VER" != *" 16."* ]]; then
  echo "ERROR: Expected PostgreSQL 16.x after install, got: $PG_VER" >&2
  exit 1
fi
psql --version

# --- 5. Redis 7 ---
apt-get install -y redis-server
redis-server --version

# --- 6. Meilisearch 1.12.8 ---
MEILI_VER="v1.12.8"
curl -fsSL "https://github.com/meilisearch/meilisearch/releases/download/${MEILI_VER}/meilisearch-linux-amd64" \
  -o /usr/local/bin/meilisearch
chmod 755 /usr/local/bin/meilisearch
mkdir -p /var/lib/meilisearch
useradd --system --home-dir /var/lib/meilisearch --shell /usr/sbin/nologin meilisearch || true
chown -R meilisearch:meilisearch /var/lib/meilisearch
meilisearch --version

# --- 7. Verify OCR & PDF tools (already installed above) ---
tesseract --version | head -n 1
pdftoppm -v 2>&1 | head -n 1

# --- 8. Install golang-migrate CLI (for running SQL migrations cleanly) ---
MIGRATE_VER="v4.18.2"
curl -fsSL "https://github.com/golang-migrate/migrate/releases/download/${MIGRATE_VER}/migrate.linux-amd64.tar.gz" \
  | tar -xz -C /usr/local/bin migrate
chmod 755 /usr/local/bin/migrate
migrate -version

# --- 9. Install argon2 CLI (for generating initial admin Argon2id password hash) ---
apt-get install -y argon2
```

### 2.4 Configure Redis 7 (Loopback + Password Required)

Edit `/etc/redis/redis.conf`:
```bash
# Generate a strong 32-byte Redis password (save in password manager!)
REDIS_PASS=$(openssl rand -hex 32)
echo "SAVE THIS REDIS PASSWORD SECURELY: $REDIS_PASS"

# Enforce loopback binding + password + AOF persistence (protects Redis Streams jobs)
sed -i 's/^bind .*/bind 127.0.0.1 ::1/' /etc/redis/redis.conf
sed -i 's/^# requirepass .*/requirepass '"$REDIS_PASS"'/' /etc/redis/redis.conf
sed -i 's/^appendonly .*/appendonly yes/' /etc/redis/redis.conf
sed -i 's/^supervised .*/supervised systemd/' /etc/redis/redis.conf

systemctl enable --now redis-server
systemctl restart redis-server
redis-cli -a "$REDIS_PASS" ping   # Expected: PONG
```

### 2.5 Systemd Unit Files (All 5 Core Services)

1. **`postgresql@16-main.service`** — Managed by the `postgresql` package (`/usr/lib/postgresql/16/bin/postgres`); verify `listen_addresses = '127.0.0.1'` in `/etc/postgresql/16/main/postgresql.conf` and enabled via `systemctl enable --now postgresql`.
2. **`redis-server.service`** — Managed by the `redis-server` package; enabled via `systemctl enable --now redis-server`.
3. **`/etc/systemd/system/meilisearch.service`** — Create with a strong generated master key (minimum 16 bytes; use 32-byte hex):
```ini
[Unit]
Description=Meilisearch 1.12.8 Search Engine (Loopback Only)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=meilisearch
Group=meilisearch
WorkingDirectory=/var/lib/meilisearch
EnvironmentFile=/etc/casefiles/meilisearch.env
ExecStart=/usr/local/bin/meilisearch \
  --http-addr 127.0.0.1:7700 \
  --env production \
  --db-path /var/lib/meilisearch/data.ms \
  --no-analytics
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/meilisearch
MemoryMax=768M

[Install]
WantedBy=multi-user.target
```
Create `/etc/casefiles/meilisearch.env` (`chmod 640`, `root:meilisearch`):
```dotenv
MEILI_MASTER_KEY=CHANGE_ME_GENERATE_WITH_OPENSSL_RAND_HEX_32
```
4. **`/etc/systemd/system/api.service`** — Copy verbatim from `docs/24-setup/templates/api.service`.
5. **`/etc/systemd/system/processor.service`** — Copy verbatim from `docs/24-setup/templates/processor.service`.

Reload systemd after creating all unit files:
```bash
systemctl daemon-reload
systemctl enable --now meilisearch
```

### 2.6 Nginx Reverse Proxy Configuration

1. Install your **Cloudflare Origin CA Certificate** (generated in Cloudflare Dashboard → SSL/TLS → Origin Server → Create Certificate, valid 15 years for `*.example-casefiles.org` and `example-casefiles.org`) and the **Cloudflare Authenticated Origin Pulls CA** (`https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/set-up/`):
```bash
mkdir -p /etc/ssl/cloudflare
# Paste Origin Cert -> /etc/ssl/cloudflare/origin.pem
# Paste Origin Key  -> /etc/ssl/cloudflare/origin.key
chmod 600 /etc/ssl/cloudflare/origin.key
chmod 644 /etc/ssl/cloudflare/origin.pem

# Download Cloudflare Authenticated Origin Pulls CA certificate
curl -fsSL https://developers.cloudflare.com/ssl/static/authenticated_origin_pull_ca.pem \
  -o /etc/ssl/cloudflare/authenticated_origin_pull_ca.pem
chmod 644 /etc/ssl/cloudflare/authenticated_origin_pull_ca.pem
```
2. Create HTTP Basic Auth credentials for `admin.<domain>` (second perimeter layer on top of Go Admin JWT):
```bash
htpasswd -c /etc/nginx/.htpasswd-admin admin-founder
chmod 640 /etc/nginx/.htpasswd-admin
chown root:www-data /etc/nginx/.htpasswd-admin
```
3. Copy `docs/24-setup/templates/cloudflare-ip-allowlist.conf` to `/etc/nginx/conf.d/00-cloudflare-trust.conf`.
4. Copy `docs/24-setup/templates/nginx-site.conf.example` to `/etc/nginx/sites-available/casefiles.conf`, replace every `CHANGE_ME_DOMAIN` placeholder with your real domain (and optionally add your founder IP to the `admin.<domain>` allowlist), then enable:
```bash
rm -f /etc/nginx/sites-enabled/default
ln -s /etc/nginx/sites-available/casefiles.conf /etc/nginx/sites-enabled/casefiles.conf
nginx -t
systemctl enable --now nginx
systemctl reload nginx
```

---

## 3. Database (PostgreSQL 16 — `scram-sha-256`, Never `trust`)

Per **`ADR-005`**, production PostgreSQL MUST enforce **`scram-sha-256`** authentication and NEVER use `trust`.

### 3.1 Enforce `scram-sha-256` and Loopback Binding

Edit `/etc/postgresql/16/main/postgresql.conf`:
```conf
listen_addresses = '127.0.0.1'
port = 5432
password_encryption = scram-sha-256
```

Edit `/etc/postgresql/16/main/pg_hba.conf` (ensure NO `trust` lines exist anywhere):
```conf
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             postgres                                peer
local   all             all                                     scram-sha-256
host    all             all             127.0.0.1/32            scram-sha-256
host    all             all             ::1/128                 scram-sha-256
```

Restart PostgreSQL:
```bash
systemctl enable --now postgresql
systemctl restart postgresql
```

### 3.2 Create Database and Least-Privilege Roles

Generate strong random passwords (save in your password manager — never commit):
```bash
DB_OWNER_PASS=$(openssl rand -hex 24)
DB_APP_PASS=$(openssl rand -hex 24)
```

Run as `postgres`:
```bash
sudo -u postgres psql <<SQL
CREATE ROLE casefiles_owner WITH LOGIN PASSWORD '${DB_OWNER_PASS}';
CREATE ROLE casefiles_app   WITH LOGIN PASSWORD '${DB_APP_PASS}';
CREATE DATABASE casefiles_prod OWNER casefiles_owner ENCODING 'UTF8';
REVOKE ALL ON DATABASE casefiles_prod FROM PUBLIC;
GRANT CONNECT ON DATABASE casefiles_prod TO casefiles_app;
SQL
```

### 3.3 Apply Production Schema Migration ONLY (Skip Dev Seed!)

Production migrations MUST run schema-only. Do NOT apply seed migrations.

Run:
```bash
export DATABASE_URL="postgres://casefiles_owner:${DB_OWNER_PASS}@127.0.0.1:5432/casefiles_prod?sslmode=disable"
cd /opt/casefiles/src
bash scripts/migrate.sh up 1
```

The trailing `1` applies migration `000001` (schema) only. Migration `000002` (`seed_dev`) MUST NOT run in production — it inserts `test-case-001` and a placeholder admin user that cannot authenticate. (`scripts/migrate.sh` also enforces a built-in guard that blocks `seed_dev` whenever `DATABASE_URL` contains `prod`.)

Verify after migration:
```bash
psql -h 127.0.0.1 -U postgres -d truecrime_prod -tAc "SELECT COUNT(*) FROM cases"
# (Or substitute your production DB name, e.g. casefiles_prod)
# Expected: 0
```

If count is `> 0`, seed migration ran accidentally. Roll back and investigate.

Grant least-privilege runtime permissions to `casefiles_app` (enforcing Threat T7 — NO `UPDATE`/`DELETE`/`TRUNCATE` on `audit_log`):
```bash
sudo -u postgres psql -d casefiles_prod <<'SQL'
GRANT USAGE ON SCHEMA public TO casefiles_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO casefiles_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO casefiles_app;

-- Threat T7: audit_log is strictly append-only (even in addition to DB trigger)
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_log FROM casefiles_app;
SQL
```

### 3.4 Create Your Production Admin Account (Argon2id)

`backend-go` verifies admin passwords with Argon2id (`m=65536, t=3, p=2, keyLen=32`). Generate your hash on the VPS without leaving the plaintext password in shell history:
```bash
read -rsp "Enter strong production Admin password (20+ chars): " ADMIN_PASS; echo
SALT=$(openssl rand -hex 16)
ADMIN_HASH=$(printf '%s' "$ADMIN_PASS" | argon2 "$SALT" -id -t 3 -m 16 -p 2 -l 32 -e)
unset ADMIN_PASS

sudo -u postgres psql -d casefiles_prod -v email="admin@CHANGE_ME_DOMAIN" -v hash="$ADMIN_HASH" <<'SQL'
INSERT INTO admin_users (email, password_hash, role, is_active)
VALUES (:'email', :'hash', 'ADMIN', TRUE);
SQL
unset ADMIN_HASH
```

### 3.5 Automated Daily Encrypted Off-Site Backups (`pg_dump` + Evidence Archive)

1. Configure `rclone` with your private Cloudflare R2 or Backblaze B2 bucket:
   ```bash
   sudo -u casefiles rclone config   # Create remote named "offsite" pointing to R2 or B2
   ```
2. Generate an `age` backup encryption key pair (store the private key OFFLINE in your password manager — never only on the VPS!):
   ```bash
   age-keygen -o /root/backup-age-private.key
   # Extract public key (starts with "age1...") and save in /etc/casefiles/backup.env
   ```
3. Copy `docs/24-setup/templates/backup-postgres.sh` to `/opt/casefiles/bin/backup-postgres.sh`, `chmod 750`, and configure `/etc/casefiles/backup.env` (`chmod 600`, owned by `casefiles`).
4. Schedule daily at `03:00 UTC` via `/etc/cron.d/casefiles-backup`:
   ```cron
   0 3 * * * casefiles /opt/casefiles/bin/backup-postgres.sh >> /var/log/casefiles-backup.log 2>&1
   ```
5. Test one manual run immediately and confirm the encrypted `.dump.age` file appears in your R2/B2 bucket.

---

## 4. DNS and Cloudflare

### 4.1 Domain & Nameservers
1. Add your domain in Cloudflare Dashboard (`dash.cloudflare.com`) on the **Free** plan.
2. If registered elsewhere (e.g., Namecheap), update your registrar's nameservers to the two Cloudflare nameservers assigned to your zone and wait for **Active** status.

### 4.2 DNS Records (ALL Orange-Cloud Proxied)
Create the following DNS records pointing to `<VPS_PUBLIC_IP>` (and IPv6 `AAAA` if provisioned), with **Proxy status = Proxied (orange cloud ON)** on EVERY record:

| Type | Name | Content | Proxy Status |
|---|---|---|---|
| `A` | `@` | `<VPS_PUBLIC_IP>` | **Proxied (Orange Cloud)** |
| `A` | `www` | `<VPS_PUBLIC_IP>` | **Proxied (Orange Cloud)** |
| `A` | `api` | `<VPS_PUBLIC_IP>` | **Proxied (Orange Cloud)** |
| `A` | `admin` | `<VPS_PUBLIC_IP>` | **Proxied (Orange Cloud)** |

> **Never create a DNS-only (grey cloud) record pointing to the VPS IP** (such as `mail`, `ssh`, or `direct`), or you will leak the origin IP. SSH directly via the VPS IP address.

### 4.3 SSL/TLS Settings
- **SSL/TLS → Overview:** Set encryption mode to **Full (strict)**.
- **SSL/TLS → Edge Certificates:** Enable **Always Use HTTPS**, **Automatic HTTPS Rewrites**, **Minimum TLS Version = 1.2**, and **HSTS** (start with `max-age=86400`, then increase to `31536000` after verifying TLS).
- **SSL/TLS → Origin Server:** Enable **Authenticated Origin Pulls** (matches `ssl_verify_client on;` in Nginx).

### 4.4 `CF-IPCountry` Header & WAF Rules (Free Tier — 5 Custom Rules Available)
- **Network → IP Geolocation:** Confirm **ON** (enabled by default on all Cloudflare plans; Cloudflare automatically injects and overwrites `CF-IPCountry` on every proxied request, preventing client spoofing).
- **Rules → Transform Rules (Optional verification):** No custom Transform Rule is needed for `CF-IPCountry` because Cloudflare sets it automatically when IP Geolocation is enabled; however, ensure no Transform Rule strips `CF-IPCountry`.
- **Security → WAF → Custom Rules (Rule 1 — Edge EU/EEA/UK Geoblock, ADR-008):**
  - **Rule Name:** `Block EU/EEA/UK Public Reader & API (ADR-008)`
  - **Expression:**
    ```text
    (ip.geoip.country in {"AT" "BE" "BG" "HR" "CY" "CZ" "DK" "EE" "FI" "FR" "DE" "GR" "HU" "IE" "IT" "LV" "LT" "LU" "MT" "NL" "PL" "PT" "RO" "SK" "SI" "ES" "SE" "IS" "LI" "NO" "GB"})
    and not (http.host eq "admin.CHANGE_ME_DOMAIN")
    and not (http.host eq "api.CHANGE_ME_DOMAIN" and http.request.uri.path eq "/health")
    ```
  - **Action:** `Block` (Note: On Free tier, Cloudflare WAF Block returns `403`; if you want the exact custom `HTTP 451 Unavailable For Legal Reasons` HTML page served by Nginx/Go to EU visitors, set this rule to **Skip/Log** or let Nginx/Go return `451` directly while keeping Cloudflare Bot Fight Mode + DDoS active. Both options block 100% of EU/EEA/UK content; Nginx + Go return the exact `HTTP 451` status required by `ADR-008`!)
- **Security → WAF → Custom Rules (Rule 2 — Admin Perimeter Protection):**
  - Restrict `http.host eq "admin.CHANGE_ME_DOMAIN"` to your founder country/IP (or protect `admin.<domain>` with **Cloudflare Zero Trust Access** free tier up to 50 seats using email OTP).
- **Security → Bots:** Enable **Bot Fight Mode** (Free tier).

---

## 5. First Deploy

### 5.1 Populate Production Environment Files (Zero Secrets in Git)

Copy the templates and replace every `CHANGE_ME_*` value with freshly generated secrets:
```bash
cp /opt/casefiles/src/docs/24-setup/templates/production-api.env.example /etc/casefiles/api.env
cp /opt/casefiles/src/docs/24-setup/templates/production-processor.env.example /etc/casefiles/processor.env

# Generate JWT_SECRET (64 hex chars) & MEILI_API_KEY (64 hex chars)
openssl rand -hex 32   # Paste into JWT_SECRET in /etc/casefiles/api.env
openssl rand -hex 32   # Paste into MEILI_MASTER_KEY in /etc/casefiles/meilisearch.env AND MEILI_API_KEY in both api.env & processor.env

# Lock down permissions
chown root:casefiles /etc/casefiles/api.env /etc/casefiles/processor.env
chmod 640 /etc/casefiles/api.env /etc/casefiles/processor.env
```

### 5.2 Pull Source Code & Build All Four Components

```bash
# 1. Clone repo (read-only deploy key or HTTPS)
git clone https://github.com/mahitss/evidence_architecture.git /opt/casefiles/src
cd /opt/casefiles/src
git checkout main

# 2. Build Go API binary
cd /opt/casefiles/src/backend-go
/usr/local/go/bin/go build -trimpath -ldflags="-s -w" -o /opt/casefiles/bin/api.new ./cmd/api
mv /opt/casefiles/bin/api.new /opt/casefiles/bin/api

# 3. Build Rust processor binary (release mode)
cd /opt/casefiles/src/processor-rust
source "$HOME/.cargo/env"
cargo build --release --bin processor
cp target/release/processor /opt/casefiles/bin/processor.new
mv /opt/casefiles/bin/processor.new /opt/casefiles/bin/processor

# 4. Build mobile-web PWA (same-origin API or https://api.<domain>)
cd /opt/casefiles/src/mobile-web
npm ci
VITE_API_URL="https://api.CHANGE_ME_DOMAIN" npm run build
rsync -a --delete dist/ /opt/casefiles/web/mobile-web/

# 5. Build admin-web SPA
cd /opt/casefiles/src/admin-web
npm ci
VITE_API_URL="https://api.CHANGE_ME_DOMAIN" \
VITE_READER_URL="https://CHANGE_ME_DOMAIN" \
  npm run build
rsync -a --delete dist/ /opt/casefiles/web/admin-web/

# 6. Fix ownership
chown -R casefiles:casefiles /opt/casefiles/bin /opt/casefiles/web
chmod 755 /opt/casefiles/bin/api /opt/casefiles/bin/processor
```

### 5.3 Start Services & Verify Local Health

```bash
systemctl enable --now api processor
systemctl status postgresql redis-server meilisearch api processor nginx --no-pager

# Local loopback checks
curl -fsS http://127.0.0.1:8080/health
curl -fsS http://127.0.0.1:9091/health
```

---

## 6. Post-Deploy Verification

Run every check below from your laptop (outside the VPS) and record PASS/FAIL before considering the deploy live:

1. **API Health Through Cloudflare:**
   ```bash
   curl -i https://api.CHANGE_ME_DOMAIN/health
   # Expected: HTTP/2 200, JSON {"status":"ok",...}
   ```
2. **Direct-to-Origin Isolation (`ADR-021` / Threat T8):**
   ```bash
   curl -m 5 -k -i --resolve api.CHANGE_ME_DOMAIN:443:<VPS_PUBLIC_IP> \
     -H "CF-IPCountry: US" https://api.CHANGE_ME_DOMAIN/api/v1/cases
   # Expected: Connection timed out (Cloud Firewall DROP) or connection reset (Nginx 444).
   # FAILURE if HTTP 200 is returned!
   ```
3. **EU/EEA/UK Geoblock (`ADR-008` — Must Return `HTTP 451`):**
   - Test from an EU VPN exit node (e.g., Germany `DE`, France `FR`, or UK `GB`) OR via a free online HTTP checker with European nodes (e.g., `check-host.net`, `geopeeker.com`):
     - `https://CHANGE_ME_DOMAIN/` → Expected: **`HTTP 451 Unavailable For Legal Reasons`** (or Cloudflare WAF block if enabled), ZERO case content.
     - `https://api.CHANGE_ME_DOMAIN/api/v1/cases` → Expected: **`HTTP 451`** with `Cache-Control: no-store`.
   - Also verify from inside the VPS via loopback that Go middleware blocks EU headers:
     ```bash
     curl -i -H "CF-IPCountry: DE" http://127.0.0.1:8080/api/v1/cases
     # Expected: HTTP/1.1 451 Unavailable For Legal Reasons
     ```
4. **Reader PWA Renders (`mobile-web`):**
   - Open `https://CHANGE_ME_DOMAIN/` from a US/India IP.
   - Verify HTTPS padlock, service worker registers in DevTools → Application, case list renders cleanly (empty state before Case 001 is published; no `test-case-001` dev seed!).
5. **Admin Portal Perimeter + JWT Login (`admin-web`):**
   - Open `https://admin.CHANGE_ME_DOMAIN/`.
   - Confirm browser prompts for Nginx HTTP Basic Auth (or Cloudflare Access) FIRST.
   - Sign in with your production `admin_users` email + Argon2id password, confirm JWT login succeeds, and confirm logout revokes the `jti` in Redis.
6. **Correction Submission & Rate Limit (`T4`):**
   - Submit a test correction on `/correction` (if a published case exists), verify `201/202` + ticket ID, then verify exceeding `3 req/hr` returns `HTTP 429` with `Retry-After`.
   - Verify login rate limit (`5 req/min`) returns `HTTP 429` on repeated bad passwords.
7. **Lighthouse Audit:**
   - Run Chrome DevTools Lighthouse (Mobile preset) against `https://CHANGE_ME_DOMAIN/`:
   - Target: **Performance >= 90, Accessibility >= 90, Best Practices >= 90, SEO >= 90**, and PWA installable checks passing.

---

## 7. Rollback Procedure

### 7.1 Emergency Stop (Immediate Public Takedown — `< 5 seconds`)
If a legal emergency, security breach, or severe defect occurs:
- **Retract a single case cleanly (`<= 60s`):** Use `admin-web` → Case → **Retract Case** (`POST /api/v1/admin/cases/{id}/retract`).
- **Stop the entire public API immediately:**
  ```bash
  sudo systemctl stop api processor
  ```
- **Take down the entire site at Cloudflare Edge:** Enable Cloudflare **Under Attack Mode** or add a temporary WAF Block rule matching `http.host contains "CHANGE_ME_DOMAIN"`.

### 7.2 Revert Application Binary or Static Frontend Bundle
Always tag known-good commits before deploying (`git tag prod-YYYYMMDD-HHMM`):
```bash
# Keep previous binaries before overwriting on deploy:
#   cp /opt/casefiles/bin/api /opt/casefiles/bin/api.prev
#   cp /opt/casefiles/bin/processor /opt/casefiles/bin/processor.prev

# Fast binary rollback:
sudo systemctl stop api processor
sudo mv /opt/casefiles/bin/api.prev /opt/casefiles/bin/api
sudo mv /opt/casefiles/bin/processor.prev /opt/casefiles/bin/processor
sudo systemctl start api processor

# Or rebuild from previous known-good git tag:
cd /opt/casefiles/src && git checkout <PREVIOUS_GOOD_TAG>
# Re-run Section 5.2 build steps and restart services.
```

### 7.3 Restore PostgreSQL From Off-Site Encrypted Backup
```bash
# 1. Stop writers first
sudo systemctl stop api processor

# 2. Download target encrypted dump from R2/B2
sudo -u casefiles rclone copy offsite:casefiles-prod-backups/casefiles_YYYYMMDD_030000.dump.age /tmp/

# 3. Decrypt using your offline age private key (copy temporarily, shred immediately after!)
age -d -i /tmp/backup-age-private.key \
  -o /tmp/restore.dump /tmp/casefiles_YYYYMMDD_030000.dump.age
shred -u /tmp/backup-age-private.key

# 4. Restore into a fresh database (keeps old DB for forensics until verified)
sudo -u postgres psql -c "ALTER DATABASE casefiles_prod RENAME TO casefiles_prod_broken_$(date +%Y%m%d%H%M);"
sudo -u postgres psql -c "CREATE DATABASE casefiles_prod OWNER casefiles_owner ENCODING 'UTF8';"
sudo -u postgres pg_restore -d casefiles_prod --no-owner --role=casefiles_owner /tmp/restore.dump
rm -f /tmp/restore.dump /tmp/casefiles_*.dump.age

# 5. Re-apply least-privilege grants for casefiles_app (Section 3.3), then restart
sudo systemctl start api processor
curl -fsS http://127.0.0.1:8080/health
```

---

## 8. Monitoring & Log Retention

### 8.1 External Uptime Monitoring (UptimeRobot — Free Tier)
1. Create a free account at `uptimerobot.com`.
2. Add two HTTP(S) monitors (5-minute interval):
   - **Monitor 1 (API Health):** `https://api.CHANGE_ME_DOMAIN/health` — Keyword check: `"status":"ok"` (alert on non-200 or missing keyword).
   - **Monitor 2 (Reader Frontend):** `https://CHANGE_ME_DOMAIN/` — HTTP 200 from US monitoring region (note: UptimeRobot's default probes include US nodes; if an EU probe hits the reader root it will see `451`, so configure Monitor 1 on `/health` as your primary alert and keep `/health` exempt from geoblocking per `ADR-021`).
3. Configure **Email Alert Contact** to your primary founder email.

### 8.2 Systemd Journal & Disk Hygiene
Cap `systemd-journald` disk usage so logs never fill the VPS NVMe:
```bash
mkdir -p /etc/systemd/journald.conf.d
cat <<'EOF' > /etc/systemd/journald.conf.d/size-limit.conf
[Journal]
SystemMaxUse=500M
MaxRetentionSec=30day
EOF
systemctl restart systemd-journald
```

Useful daily inspection commands:
```bash
journalctl -u api -n 100 --no-pager
journalctl -u processor -n 100 --no-pager
journalctl -u nginx -n 100 --no-pager
df -h && free -h
```

### 8.3 Optional Off-Box Log Forwarding (`rsyslog`)
If you later want centralized log archival (e.g., Papertrail / Better Stack free tier), enable `/etc/rsyslog.d/99-remote.conf` forwarding `api` and `processor` syslog facilities over TLS (`@@logs.provider.example:6514`). Never log request `Authorization` headers or passwords (already scrubbed by `backend-go` middleware).

### 8.4 Quarterly Maintenance Checklist
- Refresh Cloudflare IP ranges (`https://www.cloudflare.com/ips-v4` & `ips-v6`) in Cloud Firewall, UFW, and `/etc/nginx/conf.d/00-cloudflare-trust.conf`.
- Test restoring the latest off-site `pg_dump` backup to verify integrity and key access.
- Rotate `JWT_SECRET` if an admin device is ever lost/compromised (immediately invalidates all active admin tokens).
