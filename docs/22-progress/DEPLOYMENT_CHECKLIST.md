# Production Deployment Checklist (Product Owner Execution Gate)

- **Document Path:** `docs/22-progress/DEPLOYMENT_CHECKLIST.md`
- **Governing Docs:** `ADR-020` (Deployment Architecture), `ADR-021` (Cloudflare Origin Isolation), `docs/24-setup/DEPLOYMENT_RUNBOOK.md`, `docs/22-progress/LEGAL_REVIEW_BRIEF.md`
- **Hard Launch Rule:** **Do NOT execute Steps 7–12 to open public access or publish Case 001 until Steps 1–2 (external legal review + disclaimer redlines) are `DONE`.**

---

## 12-Step Go-Live Checklist

| # | Step | Owner | Prerequisite | Verification / Exit Criteria | Status |
|---|---|---|---|---|---|
| **1** | **Engage U.S. media / First Amendment lawyer & send `LEGAL_REVIEW_BRIEF.md`** (with Case 001 package + `EVIDENCE_INTEGRITY_SPEC.md`) | Product Owner | Brief finalized | Written counsel memo received covering all 4 deliverables (`$400–$1,000` target fee) | `NOT STARTED` |
| **2** | **Apply counsel redlines to disclaimer, correction copy & Case 001** (update `mobile-web/src/routes/About.tsx`, `CorrectionForm.tsx`, and `case-001-tyler-loudon.md`) | Product Owner + Implementer | Step 1 | Counsel-approved copy merged to `main`; CI (`7` jobs) green; no stub path `docs/19-compliance/COMPLIANCE.md` in UI | `NOT STARTED` |
| **3** | **Purchase domain & set up Cloudflare Free account** (plus private Cloudflare R2 or Backblaze B2 backup bucket) | Product Owner | Step 1 | Domain active on Cloudflare nameservers; private backup bucket + scoped `rclone` API token created | `NOT STARTED` |
| **4** | **Provision Linux VPS & attach Cloudflare-only Cloud Firewall (`ADR-020`, `ADR-021`)** (Hetzner US `CPX21` or DigitalOcean 4 GB, Ubuntu 24.04 LTS) | Product Owner | Step 3 | SSH Ed25519 login works; Cloud Firewall + UFW allow ONLY founder SSH (`22`) and Cloudflare `80/443` CIDRs | `NOT STARTED` |
| **5** | **Install runtimes, PostgreSQL 15 (`scram-sha-256`), Redis 7, Meilisearch 1.12.8 & Nginx** (follow `DEPLOYMENT_RUNBOOK.md` §§2–3) | Product Owner | Step 4 | `pg_hba.conf` has zero `trust` lines; migration `goto 1` ONLY applied (no `000002` dev seed); production Argon2id admin created | `NOT STARTED` |
| **6** | **Configure Cloudflare DNS (all orange-cloud), Origin CA + mTLS, Full (Strict) TLS & WAF rules** (follow `DEPLOYMENT_RUNBOOK.md` §4) | Product Owner | Step 4, Step 5 | `@`, `www`, `api`, `admin` all proxied; `nginx -t` passes; `00-cloudflare-trust.conf` & `casefiles.conf` active; `.htpasswd-admin` created | `NOT STARTED` |
| **7** | **Configure off-site encrypted backups (`backup-postgres.sh`) & run manual restore drill** (follow `DEPLOYMENT_RUNBOOK.md` §3.5) | Product Owner | Step 3, Step 5 | `age` private key stored offline in password manager; manual backup uploads `.dump.age` to R2/B2; daily `03:00 UTC` cron active | `NOT STARTED` |
| **8** | **First production deploy of `backend-go`, `processor-rust`, `mobile-web` & `admin-web`** (follow `DEPLOYMENT_RUNBOOK.md` §5) | Product Owner | Step 2, Step 5, Step 6 | `api.service` and `processor.service` active; `https://api.<domain>/health` returns HTTP `200 {"status":"ok",...}` | `NOT STARTED` |
| **9** | **Verify origin isolation (`ADR-021` T8) & EU/EEA/UK `HTTP 451` geoblock (`ADR-008`)** (follow `DEPLOYMENT_RUNBOOK.md` §6) | Product Owner | Step 8 | Direct-to-origin `curl --resolve ... <VPS_IP>` times out / resets (`444`); EU/UK test returns `HTTP 451` on both PWA and API | `NOT STARTED` |
| **10** | **Verify Admin perimeter + JWT login, insert Case 001, record counsel `legal_review_records`, & publish** (follow `docs/03-research/case-001-tyler-loudon-insertion.md`) | Product Owner | Step 2, Step 8, Step 9 | Basic Auth + JWT login works; all 6 Case 001 PDFs processed (`READY`) by Rust worker; Case 001 live on `https://<domain>/` and searchable | `NOT STARTED` |
| **11** | **Run public E2E smoke tests, correction rate-limit test, PWA install check & Lighthouse audit** (follow `DEPLOYMENT_RUNBOOK.md` §6) | Product Owner | Step 10 | Correction submission returns ticket ID (`3/hr` limit triggers `429`); PWA installs on iOS Safari & Android Chrome; Lighthouse PWA/a11y/perf/SEO all `>= 90` | `NOT STARTED` |
| **12** | **Enable UptimeRobot monitoring, journal size cap & alert test** (follow `DEPLOYMENT_RUNBOOK.md` §8) | Product Owner | Step 8 | UptimeRobot monitors `https://api.<domain>/health` (5-min interval) with verified email alert; `journald` capped at `500M` | `NOT STARTED` |

---

## Sign-Off Record (Complete Upon Go-Live)

- **Legal Counsel Sign-Off Date & Reference:** `PENDING`
- **Production Domain:** `PENDING`
- **Production Git Tag Deployed:** `PENDING`
- **Product Owner Go-Live Sign-Off:** `PENDING`
