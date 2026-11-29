# ADR-020: Production Deployment Architecture — Single VPS with Systemd and Nginx Behind Cloudflare

- **Status:** Proposed (Ready for Execution Pending External Legal Counsel Sign-Off)
- **Date:** 2026-11-29
- **Deciders:** Product Owner, Architect (MODE A)
- **Refs:** `ADR-003` (Direct Processes), `ADR-005` (Postgres Production `scram-sha-256`), `ADR-006` (Unified React/Vite SPAs), `ADR-008` (EU/EEA/UK Geoblock), `ADR-010` (Go Modular Monolith), `ADR-011` (Redis Streams), `ADR-012` (Meilisearch), `ADR-013` (S3-Compatible Storage), `ADR-014` (PWA-First), `ADR-021` (Cloudflare Origin Isolation), `docs/10-security/SECURITY_ARCHITECTURE.md`, `docs/22-progress/PO_SCOPING_DECISIONS.md` (#3, #4)

---

## Context

The Case Files application is feature-complete for v1.0 across six runtime components:
1. **`backend-go`** — Go (`1.27.4`) HTTP API serving anonymous reader routes (`/api/v1/cases*`, `/api/v1/evidence*`, `/api/v1/search`, `/api/v1/corrections`), authenticated admin routes (`/api/v1/admin/*`), and `/health`.
2. **`processor-rust`** — Rust (`1.100.0`) asynchronous worker (`target/release/processor`) consuming Redis Streams (`evidence:jobs`), extracting text from PDFs (`lopdf` + `pdftoppm` + `tesseract-ocr`), and syncing published records to Meilisearch.
3. **PostgreSQL 16** — System of record with append-only `audit_log` triggers, Q5 `CHECK` constraints, and legal-review publishing gates.
4. **Redis 7** — Streams job queue (`evidence:jobs`, `evidence:dlq`), sliding-window rate limits, idempotency cache, and admin JWT `jti` revocation denylist.
5. **Meilisearch 1.12.8** — Full-text search index (`evidence_docs`) containing strictly `PUBLISHED` cases.
6. **Two static React + Vite + Tailwind SPAs** — `mobile-web` (public reader PWA) and `admin-web` (internal desktop-only case authoring console).

### Binding Operational & Architectural Constraints
- **Budget (`PO_SCOPING_DECISIONS.md` #4):** Total 6-month infrastructure budget is **$300–$500** (covering server/hosting, domain registration, and off-site backups). Paid third-party APIs are `$0`.
- **Team (`PO_SCOPING_DECISIONS.md` #3):** Solo founder (Product Owner) with no dedicated DevOps team and no 24/7 on-call rotation. Operations must be simple, transparent, and inspectable with standard Linux tools (`systemctl`, `journalctl`, `nginx`).
- **Compliance Ingress (`ADR-008`, `ADR-021`):** All public traffic MUST transit Cloudflare so `CF-IPCountry` is trusted for EU/EEA/UK `HTTP 451` geoblocking (`SECURITY_ARCHITECTURE.md` Threat T8).
- **Existing Codebase Loopback Guard (`backend-go/internal/config/config.go` & `processor-rust/src/config.rs`):** Both compiled services currently enforce `RequiredLoopbackHost = "127.0.0.1"` on `DATABASE_URL`, `REDIS_URL`, and `MEILI_URL`, and share a local filesystem evidence directory (`LOCAL_STORAGE_ROOT` / `STORAGE_ROOT`). Moving stateful services onto separate network hosts requires modifying both binaries and shipping the cloud S3 adapter (`ADR-013`).
- **Processor CPU & Memory Profile:** `processor-rust` spawns `pdftoppm` and `tesseract-ocr` for scanned PDFs (`ADR-017`, `ADR-018`). Even with low concurrency (`WORKER_COUNT=2`), OCR bursts require 2–4 vCPUs and at least 4 GB RAM shared comfortably with Postgres, Redis, and Meilisearch.
- **Database Durability:** Daily automated encrypted `pg_dump` backups MUST be shipped off-host to immutable/versioned S3-compatible object storage (Cloudflare R2 or Backblaze B2) to protect the append-only `audit_log` and published dossiers against host failure (`SECURITY_ARCHITECTURE.md` Threat T7).

---

## Problem

Select a v1.0 production deployment architecture that stays comfortably within the `$300–$500` six-month infrastructure budget, can be provisioned and maintained by a solo founder, satisfies `ADR-008` / `ADR-021` Cloudflare-only ingress, accommodates `processor-rust` OCR bursts, and requires minimal or zero application code changes before launch.

---

## Alternatives

### Alternative 1: Single VPS (Ubuntu 24.04 LTS + systemd + Nginx Reverse Proxy Behind Cloudflare) — **SELECTED**
Run PostgreSQL 16, Redis 7, Meilisearch 1.12.8, `backend-go`, `processor-rust`, and Nginx (serving static `mobile-web/dist` and `admin-web/dist` plus reverse-proxying `/api/` and `/health`) on a single mid-tier Linux VPS (e.g., Hetzner Cloud US `CPX21` — 3 vCPU, 4 GB RAM, 80 GB NVMe, ~$9–$10/mo, or DigitalOcean Droplet 2–4 vCPU / 4 GB RAM, ~$24/mo). Cloud firewall + UFW restrict ports `80/443` strictly to Cloudflare IP ranges (`ADR-021`). Off-site daily encrypted `pg_dump` + evidence archive backups go to Cloudflare R2 (free tier up to 10 GB) or Backblaze B2 (~$0.006/GB/mo).

- **Pros:**
  - **Zero application code changes for v1.0:** `backend-go` and `processor-rust` already enforce `127.0.0.1` for Postgres, Redis, and Meilisearch and share a local filesystem root (`/var/lib/casefiles/evidence`). Single VPS matches the exact local-dev process model (`ADR-003`).
  - **Massive budget headroom:** ~$10/mo VPS ($60 / 6 months) + ~$12/yr domain + ~$0–$2/mo off-site R2/B2 backups = **~$75–$90 for 6 months**, leaving >$200–$400 unused inside the `$300–$500` infrastructure budget.
  - **Deterministic Cloudflare origin isolation:** Cloud firewall (Hetzner Cloud Firewall / DigitalOcean Cloud Firewall) + `nginx` IP allowlist enforce `ADR-021` cleanly at both L3/L4 and L7.
  - **Dedicated CPU/RAM for OCR:** 3–4 vCPUs and 4 GB RAM handle `tesseract-ocr` + `pdftoppm` spikes without container OOM-kills or serverless execution timeouts.
  - **Simple solo-founder operations:** Standard `systemd` units, `journalctl` logs, no container orchestration layer, and instant rollback by swapping binaries/symlinks.
- **Cons:**
  - Single point of failure (VPS host outage causes downtime until restored from off-site backup onto a new VPS; acceptable for a solo-founder MVP with no 24/7 SLA).
  - Manual OS patching (mitigated via `unattended-upgrades`) and manual vertical scaling if traffic grows sharply.
  - Local evidence storage (`/var/lib/casefiles/evidence`) must be backed up off-host alongside Postgres until `ADR-013` S3 adapter is enabled in v1.1.

### Alternative 2: Managed Container Platform (Fly.io, Railway, or Render)
Deploy each component as an independent managed service/container: Go API app, Rust worker app, Managed PostgreSQL, Managed Redis, Meilisearch container with persistent volume, plus Cloudflare Pages for `mobile-web` and `admin-web`.

- **Pros:**
  - Managed Postgres backups, automated TLS, git-push deploys, and independent per-service scaling.
  - Zero OS maintenance (`apt upgrade`, `systemd`, `nginx.conf`).
- **Cons:**
  - **Breaks current codebase loopback guards:** Both `backend-go` and `processor-rust` refuse non-`127.0.0.1` DB/Redis/Meili hosts and expect shared local disk for evidence files. Deploying across separate containers requires refactoring config guards AND implementing the full S3 `ObjectStore` adapter (`ADR-013`) before launch.
  - **Higher cost & budget risk:** 5 separate always-on services (Managed Postgres ~$15/mo + Managed Redis ~$10/mo + Meilisearch persistent instance ~$10/mo + Go API ~$7/mo + Rust OCR worker with >=2 GB RAM ~$15/mo = **~$57–$75/mo**, or **$342–$450 / 6 months** before overages, egress, or backup retention) leaves almost zero margin under the `$300–$500` ceiling.
  - **Harder Cloudflare origin isolation:** Many PaaS platforms assign dynamic public `*.fly.dev` / `*.onrender.com` URLs without free L3/L4 Cloudflare-only IP firewalls, complicating `ADR-021` Threat T8 mitigation.

### Alternative 3: Kubernetes (EKS, GKE, AKS, or k3s) — **REJECTED**
Run all components as Kubernetes Deployments/StatefulSets with an Ingress controller, cert-manager, and external managed Postgres/Redis.

- **Pros:**
  - Industry-standard horizontal scaling, self-healing pods, declarative GitOps.
- **Cons:**
  - **Massive operational overkill for a solo founder (`PO_SCOPING_DECISIONS.md` #3):** Control plane fees alone (~$73/mo on EKS/GKE Standard = $438 / 6 months) consume almost the entire infrastructure budget before running a single worker node.
  - High cognitive load (CNI, Ingress, PVCs, RBAC, Helm charts, upgrades) for a catalog starting at 1–10 curated static-heavy case dossiers.

### Alternative 4: Serverless (AWS Lambda / Cloudflare Workers + Managed Serverless DB/Queues) — **REJECTED**
Rewrite Go API into serverless handlers, offload OCR to cloud batch jobs, replace Redis Streams with SQS/Cloudflare Queues, and use Neon/Supabase Postgres + Algolia/Meilisearch Cloud.

- **Pros:**
  - Scale-to-zero idle cost; automatic global edge scaling.
- **Cons:**
  - **Incompatible with existing Rust PDF/OCR pipeline:** `processor-rust` relies on native `tesseract-ocr` + `poppler-utils` (`pdftoppm`) binaries with up to `90s` OCR timeouts and local disk scratch space (`SECURITY_ARCHITECTURE.md` T3), which fails or requires complex container-Lambda rewrites.
  - **Incompatible with existing Go modular monolith (`ADR-010`) and Redis Streams (`ADR-011`):** Requires architectural rewrite of already-tested, CI-verified services.
  - **Unpredictable cost / vendor lock-in:** Meilisearch Cloud alone starts around ~$30/mo; viral PDF downloads or accidental infinite retries can breach the `$500` budget ceiling.

---

## Hosting Provider Decision Matrix (For Selected Alternative 1: Single VPS)

| Criterion | **Hetzner Cloud (US: Ashburn / Hillsboro)** *(Recommended)* | **DigitalOcean (NYC / SFO)** *(Runner-Up)* | **Akamai / Linode (US-East / US-West)** | **Oracle Cloud Free Tier (OCI)** *(Not Recommended for Prod)* |
|---|---|---|---|---|
| **Recommended Spec** | `CPX21`: 3 vCPU (AMD), 4 GB RAM, 80 GB NVMe, 20 TB egress | Basic Regular: 2 vCPU, 4 GB RAM, 80 GB SSD, 4 TB egress | Shared 4 GB: 2 vCPU, 4 GB RAM, 80 GB SSD, 4 TB egress | Ampere A1 (up to 4 OCPU / 24 GB RAM Always Free) |
| **Monthly Cost** | **~$8.99–$10.50 / mo** | ~$24.00 / mo | ~$24.00 / mo | $0 / mo (Always Free) |
| **6-Month Total (VPS only)** | **~$54–$63** | ~$144 | ~$144 | $0 |
| **Cloud Firewall (Free L3/L4 for ADR-021)** | Yes — Free Cloud Firewall with JSON/CLI/Web rules | Yes — Free Cloud Firewall (`doctl` / Web) | Yes — Free Cloud Firewall | Yes — VCN Security Lists (complex UI) |
| **US Region Availability (Target Content)** | Yes (`ash` Ashburn VA, `hil` Hillsboro OR) | Yes (`nyc1/3`, `sfo3`) | Yes (`us-east`, `us-west`) | Yes (frequent "Out of Host Capacity" on free shapes) |
| **Solo-Founder Reliability & Risk** | High reliability, fast NVMe, simple UI/CLI (`hcloud`), predictable billing | Excellent docs, beginner-friendly UI, slightly pricier for 3+ vCPU | Mature, stable, straightforward UI | **High risk:** Oracle aggressively reclaims "idle" Always Free instances and terminates accounts without warning; poor support on free tier |
| **Verdict** | **Primary Choice** (best CPU/RAM per dollar for OCR + free firewall) | **Best Alternative** if Hetzner account verification is declined | Viable backup | **Rejected for production** (acceptable only for throwaway staging tests) |

### Projected 6-Month Production Budget (Selected Architecture)
| Line Item | Provider | Monthly | 6-Month Total |
|---|---|---|---|
| Production VPS (`3 vCPU / 4 GB RAM / 80 GB NVMe`) | Hetzner Cloud US (`CPX21`) | ~$10.00 | ~$60.00 |
| Domain Registration (`.org` / `.com`) | Cloudflare Registrar (at-cost) | ~$1.00 | ~$12.00 (1-yr upfront) |
| DNS, Edge TLS, WAF, Geoblock, CDN | Cloudflare Free Plan | $0.00 | $0.00 |
| Off-site Encrypted Backups (`pg_dump` + evidence tarball) | Cloudflare R2 (10 GB free) or Backblaze B2 | ~$0.00–$1.50 | ~$0.00–$9.00 |
| External Uptime Monitoring | UptimeRobot Free Tier (5-min HTTP check) | $0.00 | $0.00 |
| **Total Estimated 6-Month Infrastructure Cost** | — | **~$11–$12.50/mo** | **~$72–$81** *(well under `$300–$500` budget)* |

*(If DigitalOcean 4 GB Droplet is chosen instead of Hetzner, 6-month total is ~$156–$165 — still less than half of the `$300–$500` budget.)*

---

## Selected

1. **Adopt Alternative 1 (Single VPS — Ubuntu 24.04 LTS, 3–4 vCPU, 4 GB RAM, 80 GB NVMe) on Hetzner Cloud US (Ashburn/Hillsboro), with DigitalOcean as the pre-approved fallback.**
2. **Process Management:** Run all five backend/data services directly via hardened `systemd` units (matching `ADR-003` zero-Docker philosophy):
   - `postgresql.service` (PostgreSQL 16, bound strictly to `127.0.0.1:5432`, `scram-sha-256` auth per `ADR-005`)
   - `redis-server.service` (Redis 7, bound strictly to `127.0.0.1:6379`, password-authenticated `requirepass`)
   - `meilisearch.service` (Meilisearch 1.12.8, bound strictly to `127.0.0.1:7700`, `--env production` + master key)
   - `api.service` (`backend-go` binary at `/opt/casefiles/bin/api`, bound to `127.0.0.1:8080`)
   - `processor.service` (`processor-rust` binary at `/opt/casefiles/bin/processor`, health endpoint on `127.0.0.1:9091`)
3. **Web Ingress & Static Hosting:** Run **Nginx** on the same VPS listening on `443` (TLS via Cloudflare Origin Certificate) and `80` (301 redirect to HTTPS):
   - `<domain>` and `www.<domain>` → static `mobile-web/dist` + `/api/v1/*` reverse-proxied to `127.0.0.1:8080`
   - `api.<domain>` → reverse-proxied to `127.0.0.1:8080` (with `/health` exposed for Cloudflare/uptime monitoring)
   - `admin.<domain>` → static `admin-web/dist` + `/api/v1/*` reverse-proxied to `127.0.0.1:8080`, protected by HTTP Basic Auth (`htpasswd`) AND optional founder IP allowlist (or Cloudflare Access Zero Trust free tier) in addition to the Go JWT Bearer token (`SECURITY_ARCHITECTURE.md` T2).
4. **Cloudflare Origin Isolation (`ADR-021`):** Cloud firewall + Nginx allowlist restrict ports `80/443` exclusively to Cloudflare IPv4/IPv6 ranges.
5. **Backup & Recovery Strategy:**
   - Daily `03:00 UTC` cron/systemd timer running `backup-postgres.sh`: creates compressed `pg_dump --format=custom`, encrypts with `age` or `gpg` (or server-side SSE + private bucket), syncs to off-site S3-compatible bucket (Cloudflare R2 or Backblaze B2) via `rclone` / `aws s3 cp`, retains 30 daily backups, and mirrors `/var/lib/casefiles/evidence` off-site nightly.
   - Quarterly manual restore test onto a disposable local database verified by the PO.

---

## Rationale

A single well-hardened VPS is the highest-leverage architecture for a solo founder launching a read-heavy, curated public-record archive with 1–10 cases:
- **Architectural fidelity:** Preserves the exact `127.0.0.1` security boundary already enforced in `backend-go/internal/config/config.go` and `processor-rust/src/config.rs`, eliminating pre-launch refactors and regression risk.
- **Cost discipline:** Keeps 6-month infrastructure spend under `$100` (or `~$165` on DigitalOcean), protecting the `$2,000` total budget ceiling so the bulk remains available for mandatory external legal counsel (`$1,000–$1,500`) and PACER/FOIA filings (`$200`).
- **Operational simplicity:** A single `ssh` target, five `systemctl` services, one Nginx vhost file, and one backup script mean a solo founder can diagnose or roll back an incident in under 5 minutes.
- **Performance headroom:** Because Cloudflare caches static PWA assets and Nginx serves immutable Vite bundles with `Cache-Control: public, max-age=31536000, immutable`, a 3-vCPU / 4 GB VPS can sustain thousands of concurrent readers while keeping 2 vCPUs free for infrequent admin PDF uploads and OCR runs.
- **PostgreSQL 16 lifecycle & Ubuntu 24.04 alignment:** PG 15 reaches EOL in Nov 2027; PG 16 ships by default on Ubuntu 24.04 LTS (no third-party apt repository required), and our SQL migrations use no PG 15-specific features.

---

## Trade-offs

- **No active-active high availability:** A host hardware failure causes downtime until the PO provisions a fresh VPS from `docs/24-setup/DEPLOYMENT_RUNBOOK.md` and restores the nightly off-site backup (RPO `<= 24 hours`, RTO `~1–2 hours`). Acceptable for v1.0 (`PO_SCOPING_DECISIONS.md` #3).
- **Local evidence storage during v1.0:** Until the `ADR-013` remote S3 backend is wired into `backend-go` and `processor-rust`, evidence PDFs live on the VPS NVMe disk (`/var/lib/casefiles/evidence`) and rely on nightly off-site `rclone sync` backups rather than multi-AZ object storage.
- **Build-on-box vs. CI artifact deploy:** Compiling Rust (`processor-rust`) on a 4 GB VPS can take 3–5 minutes and spike RAM; enabling a 2 GB swap file (or building release artifacts in GitHub Actions and `rsync`/`scp`-ing binaries to the VPS) prevents OOM during builds.

---

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **VPS disk fills up (logs, Meili, backups, PDFs)** | Medium | High | Cap `journald` to `500M`, prune local backups after off-site upload (keep 7 local / 30 off-site), monitor disk usage (`df -h`), 80 GB NVMe gives ~10x headroom for v1.0. |
| **OCR spike starves Postgres/API** | Medium | Medium | `processor.service` runs with `Nice=10`, `CPUQuota=150%`, `MemoryMax=1536M`, and `WORKER_COUNT=2` (`ADR-017`). |
| **Direct-to-origin IP discovery bypasses Cloudflare geoblock (T8)** | Medium | High | Mitigated in full by `ADR-021` (Cloud Firewall + UFW + Nginx Cloudflare IP allowlist + Cloudflare Origin CA certificate). |
| **Unpatched OS vulnerabilities** | Medium | High | Enable `unattended-upgrades` for security patches; SSH key-only auth (`PasswordAuthentication no`); `fail2ban` on SSH; non-root service accounts. |

---

## Consequences

- `docs/24-setup/DEPLOYMENT_RUNBOOK.md` and `docs/24-setup/templates/*` target Ubuntu 24.04 LTS + `systemd` + Nginx + Cloudflare.
- Zero changes are required to `backend-go/`, `processor-rust/`, `mobile-web/`, or `admin-web/` for initial deployment.
- Production PostgreSQL MUST follow `ADR-005` (`scram-sha-256`, never `trust`) and apply ONLY migration `000001_init.up.sql` (never `000002_seed_dev.up.sql`).
- Migrations are tested on PostgreSQL 15 locally and PostgreSQL 16 in production; CI must run on PostgreSQL 16 to catch version drift (tracked for future CI update).

---

## Reversal Strategy

This architecture has a clean, staged scale-out path if traffic exceeds 10,000+ MAU or multi-region HA becomes necessary:
1. **Stage 1 (Zero code change):** Vertically resize VPS (e.g., Hetzner `CPX31` 4 vCPU / 8 GB RAM or `CPX41` 8 vCPU / 16 GB RAM) in <5 minutes.
2. **Stage 2 (Enable `ADR-013` S3 adapter):** Move `/var/lib/casefiles/evidence` to Cloudflare R2 / Backblaze B2 so API and worker become stateless with respect to files.
3. **Stage 3 (Split stateful tier):** Relax the `127.0.0.1` config guard (gated behind explicit `ALLOW_REMOTE_DATASTORES=true` + TLS verification) and move PostgreSQL/Redis to managed instances or dedicated nodes behind a private VPC.
