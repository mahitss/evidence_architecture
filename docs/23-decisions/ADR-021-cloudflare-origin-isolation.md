# ADR-021: Cloudflare Origin Isolation and Geoblock Integrity (Threat T8 Mitigation)

- **Status:** Proposed (Mandatory Before Production Traffic)
- **Date:** 2026-11-29
- **Deciders:** Product Owner, Architect (MODE A)
- **Refs:** `ADR-008` (Geoblock EU/EEA/UK at Launch), `ADR-015` (Anonymous Reader with Geoblock Middleware), `ADR-020` (Single VPS Deployment Architecture), `docs/10-security/SECURITY_ARCHITECTURE.md` (Threat T8), `backend-go/internal/server/middleware/geoblock.go`, `docs/24-setup/templates/cloudflare-ip-allowlist.conf`

---

## Context

Under `ADR-008`, public access to the Case Files reader PWA and public API endpoints (`/api/v1/cases*`, `/api/v1/evidence*`, `/api/v1/search`, `/api/v1/corrections`) is blocked for all **27 EU member states, 3 EEA states (`IS`, `LI`, `NO`), and the United Kingdom (`GB`, `UK`)** with `HTTP 451 Unavailable For Legal Reasons`.

The Go geoblock middleware (`backend-go/internal/server/middleware/geoblock.go`) inspects the `CF-IPCountry` request header:
- If `CF-IPCountry` matches any of the 32 blocked codes, Go immediately returns static `HTTP 451` HTML with `Cache-Control: no-store`.
- If `CF-IPCountry` is absent, Go currently allows the request through (to support local development without Cloudflare).
- In addition, Nginx serves static `mobile-web/dist` files directly without hitting `backend-go`.

In `docs/10-security/SECURITY_ARCHITECTURE.md`, **Threat T8** identifies the critical bypass vector:
> *"Attacker sends spoofed `X-Forwarded-For: 8.8.8.8` or `CF-IPCountry: US` directly [to the origin VPS IP] to bypass EU/EEA/UK block."*

If the origin VPS accepts HTTP/HTTPS connections directly from the public internet:
1. Anyone in the EU/EEA/UK who discovers the origin VPS IP (via historical DNS, TLS certificate transparency logs, or Shodan) can connect directly with `curl -H "Host: example.org" -H "CF-IPCountry: US" https://<ORIGIN_IP>/api/v1/cases` and completely bypass `ADR-008`.
2. Direct hits also bypass Cloudflare WAF, DDoS protection, and edge rate-limiting.

---

## Problem

Guarantee that the production origin VPS cannot be reached directly on ports `80/443` by any client outside Cloudflare's network, ensuring `CF-IPCountry` is exclusively injected and overwritten by Cloudflare's edge, while still allowing automated external health monitoring and preventing EU/EEA/UK access to both static PWA assets and dynamic API routes.

---

## Alternatives

### Alternative 1: Direct Origin Exposure + Application/Nginx Header Check Only (No Network-Layer Cloudflare Restriction) — **REJECTED**
Expose Nginx directly on `0.0.0.0:443` to the entire internet (with Let's Encrypt TLS) and rely on Cloudflare DNS proxying plus Nginx/Go checking `CF-IPCountry`.

- **Why Rejected:** Completely fails Threat T8. DNS proxying hides the origin IP only by obscurity; Shodan/Censys IPv4 scans and Certificate Transparency logs expose the origin IP within hours. Once known, any attacker can forge `CF-IPCountry: US` or omit `CF-IPCountry` entirely to reach the origin directly.

### Alternative 2: Cloudflare Tunnel (`cloudflared` Daemon on Origin VPS) — **EVALUATED (Viable Optional Upgrade, Not Primary Default for v1.0)**
Run Cloudflare's `cloudflared` outbound-only daemon on the VPS, close inbound ports `80` and `443` completely at the firewall (allowing only SSH), and route all Cloudflare traffic through an outbound encrypted tunnel to `127.0.0.1:8080` / local Nginx.

- **Pros:**
  - **Strongest IP concealment:** Zero inbound HTTP/HTTPS ports open on the VPS; origin IP cannot be probed even if leaked.
  - No need to maintain Cloudflare IP allowlists when Cloudflare occasionally updates its CIDR ranges.
  - Works seamlessly with Cloudflare Zero Trust Access for `admin.<domain>`.
- **Cons:**
  - Introduces an additional always-on third-party daemon (`cloudflared`) and persistent tunnel control-plane dependency; tunnel token rotation/management adds another moving part for a solo founder.
  - Slightly harder local debugging of raw Nginx TLS/SNI behavior compared to standard HTTPS + Origin Certificate.
  - Free-tier Cloudflare Tunnel bandwidth/connection limits and occasional daemon upgrades must be monitored.
- **Evaluation Verdict:** Strong, well-supported **optional hardening upgrade** once the founder is comfortable operating the base VPS; not mandated over Cloud Firewall + Nginx allowlist for initial launch so the stack remains standard Linux/Nginx with zero proprietary tunnel daemons.

### Alternative 3: IP Allowlist Only Without Cloudflare (Origin GeoIP Database Like MaxMind GeoLite2) — **REJECTED**
Bypass Cloudflare entirely, open Nginx to the public internet, and run local `ngx_http_geoip2_module` with MaxMind GeoLite2 databases on the VPS.

- **Why Rejected:**
  - Violates `ADR-008` and `SECURITY_ARCHITECTURE.md` T8 (which standardize on Cloudflare edge `CF-IPCountry` and edge WAF/DDoS protection).
  - Requires MaxMind account registration, license key management, automated weekly `.mmdb` database downloads, and compiling third-party Nginx dynamic modules.
  - Leaves the single small VPS exposed directly to volumetric L3/L4/L7 DDoS floods with zero free edge absorption.

### Alternative 4: Mandatory Cloudflare Proxy (Orange Cloud) + Dual-Layer Origin Isolation (Cloud Firewall Allowlist + Nginx Cloudflare IP Allowlist + Cloudflare Origin CA TLS) — **SELECTED**
Route all public hostnames (`<domain>`, `www.<domain>`, `api.<domain>`, `admin.<domain>`) strictly through Cloudflare Proxy ("orange cloud"), enforce an **exact Cloudflare IPv4/IPv6 allowlist at BOTH the hosting Cloud Firewall (L3/L4) and Nginx (L7)**, install a **Cloudflare Origin CA Certificate** (15-year cert trusted only by Cloudflare, not public browsers — avoids public Let's Encrypt CT log leakage of the origin IP), enable **SSL/TLS Full (Strict)** + **Authenticated Origin Pulls (mTLS)** in Cloudflare, and enforce `ADR-008` EU/EEA/UK geoblocking at **three layers**:
1. **Cloudflare Edge WAF Custom Rule** (blocks EU/EEA/UK at the edge before traffic even reaches the VPS),
2. **Nginx Origin Rule** (rejects missing `CF-IPCountry` on public routes and returns `451` for EU/EEA/UK even for static `mobile-web/dist` assets), and
3. **Go `Geoblock` Middleware** (application defense-in-depth on `/api/v1/*`).

---

## Selected

1. **All production traffic MUST flow through Cloudflare Proxy (orange cloud).** Direct origin access on ports `80/443` is prohibited and dropped at both the Cloud Firewall and Nginx.
2. **Authoritative Cloudflare IP Ranges (Source: `https://www.cloudflare.com/ips/`, Verified `2026-11-29`):**
   - **IPv4 (15 CIDRs):**
     `173.245.48.0/20`, `103.21.244.0/22`, `103.22.200.0/22`, `103.31.4.0/22`, `141.101.64.0/18`, `108.162.192.0/18`, `190.93.240.0/20`, `188.114.96.0/20`, `197.234.240.0/22`, `198.41.128.0/17`, `162.158.0.0/15`, `104.16.0.0/13`, `104.24.0.0/14`, `172.64.0.0/13`, `131.0.72.0/22`
   - **IPv6 (7 CIDRs):**
     `2400:cb00::/32`, `2606:4700::/32`, `2803:f800::/32`, `2405:b500::/32`, `2405:8100::/32`, `2a06:98c0::/29`, `2c0f:f248::/32`
3. **Cloud Firewall Allowlist Configuration (Exact JSON & YAML Specs):**

#### Hosting Firewall Spec — JSON (Hetzner Cloud Firewall / Generic REST API Format)
```json
{
  "name": "casefiles-prod-cloudflare-only",
  "rules": [
    {
      "description": "Allow SSH from founder static/VPN IP only (replace placeholder)",
      "direction": "in",
      "protocol": "tcp",
      "port": "22",
      "source_ips": [
        "CHANGE_ME_FOUNDER_IP/32"
      ]
    },
    {
      "description": "Allow HTTPS (443) strictly from Cloudflare IPv4 & IPv6 edge ranges",
      "direction": "in",
      "protocol": "tcp",
      "port": "443",
      "source_ips": [
        "173.245.48.0/20",
        "103.21.244.0/22",
        "103.22.200.0/22",
        "103.31.4.0/22",
        "141.101.64.0/18",
        "108.162.192.0/18",
        "190.93.240.0/20",
        "188.114.96.0/20",
        "197.234.240.0/22",
        "198.41.128.0/17",
        "162.158.0.0/15",
        "104.16.0.0/13",
        "104.24.0.0/14",
        "172.64.0.0/13",
        "131.0.72.0/22",
        "2400:cb00::/32",
        "2606:4700::/32",
        "2803:f800::/32",
        "2405:b500::/32",
        "2405:8100::/32",
        "2a06:98c0::/29",
        "2c0f:f248::/32"
      ]
    },
    {
      "description": "Allow HTTP (80) strictly from Cloudflare ranges (301 redirect to HTTPS only)",
      "direction": "in",
      "protocol": "tcp",
      "port": "80",
      "source_ips": [
        "173.245.48.0/20",
        "103.21.244.0/22",
        "103.22.200.0/22",
        "103.31.4.0/22",
        "141.101.64.0/18",
        "108.162.192.0/18",
        "190.93.240.0/20",
        "188.114.96.0/20",
        "197.234.240.0/22",
        "198.41.128.0/17",
        "162.158.0.0/15",
        "104.16.0.0/13",
        "104.24.0.0/14",
        "172.64.0.0/13",
        "131.0.72.0/22",
        "2400:cb00::/32",
        "2606:4700::/32",
        "2803:f800::/32",
        "2405:b500::/32",
        "2405:8100::/32",
        "2a06:98c0::/29",
        "2c0f:f248::/32"
      ]
    }
  ]
}
```

#### Hosting Firewall Spec — YAML (Declarative Reference / Ansible / Cloud-Init)
```yaml
firewall:
  name: casefiles-prod-cloudflare-only
  default_inbound_policy: DROP
  default_outbound_policy: ACCEPT
  inbound_rules:
    - name: ssh-founder
      protocol: tcp
      port: 22
      sources:
        - CHANGE_ME_FOUNDER_IP/32
    - name: https-cloudflare-only
      protocol: tcp
      port: 443
      sources:
        - 173.245.48.0/20
        - 103.21.244.0/22
        - 103.22.200.0/22
        - 103.31.4.0/22
        - 141.101.64.0/18
        - 108.162.192.0/18
        - 190.93.240.0/20
        - 188.114.96.0/20
        - 197.234.240.0/22
        - 198.41.128.0/17
        - 162.158.0.0/15
        - 104.16.0.0/13
        - 104.24.0.0/14
        - 172.64.0.0/13
        - 131.0.72.0/22
        - 2400:cb00::/32
        - 2606:4700::/32
        - 2803:f800::/32
        - 2405:b500::/32
        - 2405:8100::/32
        - 2a06:98c0::/29
        - 2c0f:f248::/32
    - name: http-cloudflare-only
      protocol: tcp
      port: 80
      sources: *https_sources # Same 15 IPv4 + 7 IPv6 Cloudflare CIDRs above
```

4. **Origin Nginx Non-Cloudflare Rejection & Real-IP Extraction:**
   - Include `/etc/nginx/snippets/cloudflare-ip-allowlist.conf` (templated at `docs/24-setup/templates/cloudflare-ip-allowlist.conf`) in every public `server {}` block.
   - Important Nginx ordering note: Nginx `allow`/`deny` evaluates against the **rewritten** `$remote_addr` if `set_real_ip_from` is active! Therefore, to prevent `set_real_ip_from` from rewriting `$remote_addr` before access control checks, use `geo $realip_remote_addr $is_cloudflare_ip` (which ALWAYS inspects the actual TCP socket peer IP, even when `real_ip_header CF-Connecting-IP` is enabled!):
   ```nginx
   # In /etc/nginx/conf.d/00-cloudflare-trust.conf (http {} context):
   # Verify actual TCP peer IP ($realip_remote_addr) BEFORE real-IP rewrite.
   geo $realip_remote_addr $is_cloudflare_ip {
       default 0;
       # IPv4 (https://www.cloudflare.com/ips-v4)
       173.245.48.0/20   1;
       103.21.244.0/22   1;
       103.22.200.0/22   1;
       103.31.4.0/22     1;
       141.101.64.0/18   1;
       108.162.192.0/18  1;
       190.93.240.0/20   1;
       188.114.96.0/20   1;
       197.234.240.0/22  1;
       198.41.128.0/17   1;
       162.158.0.0/15    1;
       104.16.0.0/13     1;
       104.24.0.0/14     1;
       172.64.0.0/13     1;
       131.0.72.0/22     1;
       # IPv6 (https://www.cloudflare.com/ips-v6)
       2400:cb00::/32    1;
       2606:4700::/32    1;
       2803:f800::/32    1;
       2405:b500::/32    1;
       2405:8100::/32    1;
       2a06:98c0::/29    1;
       2c0f:f248::/32    1;
   }

   # Inside every server {} block:
   if ($is_cloudflare_ip = 0) {
       return 444; # Drop connection immediately without leaking headers/banners
   }
   ```
   - Additionally, configure **Cloudflare Authenticated Origin Pulls (mTLS)** in Nginx (`ssl_client_certificate /etc/ssl/cloudflare/authenticated_origin_pull_ca.pem; ssl_verify_client on;`) so even a spoofed packet or another Cloudflare customer pointing a rogue domain at our origin IP cannot complete a TLS handshake unless authenticated by Cloudflare's origin-pull CA!
   - Also configure a catch-all `default_server` block returning `444` so direct IP / unknown `Host` requests receive zero response.

5. **Health Check Path (`/health`) Accessibility:**
   - External uptime monitors (UptimeRobot free tier) check **`https://api.<domain>/health`** **through Cloudflare** (orange-cloud proxied), NOT via the raw origin IP.
   - `GET /health` is explicitly exempted from EU/EEA/UK geoblocking in BOTH Cloudflare WAF (rule excludes `http.request.uri.path eq "/health"`) and Go (`backend-go/internal/server/middleware/geoblock.go` only wraps reader routes, never `/health`) so EU/US monitoring probes from UptimeRobot always receive `HTTP 200 {"status":"ok",...}`.
   - Localhost health checks on the VPS itself can also hit `http://127.0.0.1:8080/health` (API) and `http://127.0.0.1:9091/health` (Rust processor) directly without touching Nginx or the firewall.

---

## Rationale

Combining three independent barriers — (1) Cloud Firewall L3/L4 drop for non-Cloudflare IPs, (2) Nginx `$realip_remote_addr` check returning `444` + Authenticated Origin Pulls mTLS, and (3) Cloudflare Edge WAF + Nginx + Go `CF-IPCountry` enforcement — eliminates single-point-of-failure misconfiguration. Even if the Cloud Firewall is temporarily misconfigured, Nginx still drops direct connections (`444`). Even if a Cloudflare WAF rule is paused during debugging, Nginx and Go still return `HTTP 451` for all 32 EU/EEA/UK country codes. Using a Cloudflare Origin CA certificate instead of Let's Encrypt also prevents the origin IP from appearing in public TLS scans tied to the domain.

---

## Trade-offs

- **Cloudflare IP list maintenance:** Cloudflare updates its published IP ranges infrequently (typically 0–1 times per year). A monthly cron check or quarterly review against `https://www.cloudflare.com/ips-v4` and `https://www.cloudflare.com/ips-v6` is required to keep Cloud Firewall + `cloudflare-ip-allowlist.conf` synchronized.
- **No direct HTTPS testing by IP:** Testing origin Nginx directly from the founder's laptop requires either SSH port-forwarding (`ssh -L 8080:127.0.0.1:8080 user@vps`) or querying via the Cloudflare hostname.
- **Commercial VPN caveat (`ADR-008`):** Origin isolation eliminates *header spoofing* (Threat T8a), not commercial VPN exit-node routing (Threat T8b), which remains mitigated legally via zero EU-origin cases, zero user accounts (`ADR-007`), and explicit non-targeting language.

---

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **Cloudflare adds a new CIDR and legitimate users see 444/timeout** | Low | Medium | Subscribe to Cloudflare IP change announcements (`cloudflare.com/ips/`); keep a documented refresh snippet in `DEPLOYMENT_RUNBOOK.md`. |
| **Founder locks self out of SSH via Cloud Firewall IP change** | Medium | Medium | Cloud Firewall allows immediate edit from Hetzner/DigitalOcean web console; never lock console access. |
| **Nginx `set_real_ip_from` breaks naive `allow/deny`** | High (if misconfigured) | High | Explicitly prevented in our template by using `geo $realip_remote_addr $is_cloudflare_ip` instead of naive `allow/deny` on rewritten `$remote_addr`. |

---

## Consequences

- `docs/24-setup/templates/cloudflare-ip-allowlist.conf` and `docs/24-setup/templates/nginx-site.conf.example` implement this exact dual-layer `$realip_remote_addr` + `CF-IPCountry` enforcement.
- `docs/24-setup/DEPLOYMENT_RUNBOOK.md` verifies direct-to-origin rejection (`curl --resolve ... https://<ORIGIN_IP>` MUST time out or close connection) as a mandatory post-deploy gate.
- `UptimeRobot` monitors `https://api.<domain>/health` through Cloudflare, never raw VPS IP.

---

## Reversal Strategy

If the founder later prefers zero open inbound HTTP/HTTPS ports without maintaining Cloudflare CIDR lists:
1. Install `cloudflared` on the VPS and establish a Cloudflare Tunnel pointing to `http://127.0.0.1:80` (or `https://127.0.0.1:443`).
2. Switch DNS records to the tunnel CNAME in Cloudflare.
3. Remove inbound TCP `80` and `443` rules from the Cloud Firewall entirely (leaving only SSH).
4. Mark this ADR as Superseded by a Cloudflare Tunnel ADR.
