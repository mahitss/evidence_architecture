# CI Verification Checklist (`UNVERIFIED-IN-SANDBOX` Consolidated Tracker)

- **Document Path:** `docs/22-progress/CI_VERIFICATION_CHECKLIST.md`
- **Purpose:** Single authoritative checklist consolidating every `UNVERIFIED-IN-SANDBOX` item and frontend audit gap, mapped to the GitHub Actions CI jobs in `.github/workflows/ci.yml`.
- **Closes:** Follow-up `FU9` (Prompt 8d audit), `FU1`, `FU8`, and 8f-1 reader audit gaps #1 and #3
- **Cross-Reference:** `docs/22-progress/STATUS_LEDGER.md`, `.github/workflows/ci.yml`

---

## Mandatory CI Verification Matrix

| # | Item | Source prompt | What to verify | How to verify | Status | CI Job |
|---|---|---|---|---|---|---|
| 1 | Non-root Makefile `services-up`/`services-down` | P5, ADR-003 | `make services-up` and `make services-down` work cleanly as a non-root user (`run_as()` Branch 2, no `su`/`chown`) | Run `make env-check && make services-up && make services-status && make services-down` on a non-root runner with local Postgres/Redis binaries installed (not service containers) | UNVERIFIED (not yet covered — deferred to 8h) | Deferred to 8h |
| 2 | Live `tesseract` OCR | P8d, ADR-017 | `tesseract` subprocess OCR extracts accurate UTF-8 text from scanned image-only PDFs within timeout | Install `tesseract-ocr` and `poppler-utils` via `apt-get` in CI; run `cargo test --all` and `cargo test ocr -- --nocapture` verifying live `tesseract` detection and execution | VERIFIED-VIA-CI | `rust-test` |
| 3 | `lopdf` vs. `pdfium` quality benchmark | P8d, P8e, ADR-018 | `lopdf` meets minimum extraction thresholds (`> 500` chars, `> 100` distinct words) on CI benchmark fixtures (real DOJ/SEC/PACER corpus fixtures to be expanded in a later prompt) | Run `cargo test --test pdf_quality -- --nocapture` in CI; fail job if thresholds regress | VERIFIED-VIA-CI | `rust-test` |
| 4 | `staticcheck` pinned version (`FU1`) | P8c, P8d, `CI_CD_DESIGN.md` | `honnef.co/go/tools/cmd/staticcheck@v0.8.2` (`2026.2.2`) compiles cleanly on Go `1.27.4` and passes `staticcheck ./...` with zero findings | Run `go install honnef.co/go/tools/cmd/staticcheck@v0.8.2` and `cd backend-go && staticcheck ./...` in CI | VERIFIED-VIA-CI | `go-test` |
| 5 | Full pipeline: admin upload -> Rust process -> Meilisearch index -> reader search & UI | P8e, P8f-1, P8f-2 | End-to-end ingest, async extraction, legal review, publish indexing, anonymous reader browse/search, geoblock 451, and corrections round-trip against live Postgres 15, Redis 7, Meilisearch v1.12.8, `backend-go`, and `processor-rust` | Execute `go test ./test/integration/... -race -count=1` and Playwright `e2e/specs/*.spec.ts` against live backend, processor, and preview servers | VERIFIED-VIA-CI | `go-test`, `e2e-real-backend` |
| 6 | Lighthouse PWA / Accessibility / Performance / Best Practices / SEO gates | P8f-1 (gap #3) | `mobile-web` production build meets `performance >= 90`, `accessibility >= 95`, `best-practices >= 90`, `pwa >= 90`, `seo >= 90` on `/` and `/case/test-case-001` | Run `@lhci/cli@0.13.1 autorun --config=e2e/lighthouserc.json` against `mobile-web` preview and upload HTML report artifact | VERIFIED-VIA-CI | `lighthouse` |
| 7 | OpenAPI 3.1 contract lint & web bundle size budgets | P8d, P8f-1, P8f-2 | `openapi.yaml` passes Redocly with 0 errors/0 warnings; `mobile-web` main chunk `<= 500 KB` gz and `admin-web` main chunk `<= 800 KB` gz | Run `@redocly/cli lint docs/09-api/openapi.yaml` and Vite build + gzip budget enforcement | VERIFIED-VIA-CI | `openapi-lint`, `web-test` |

---

## Tracking Policy

- Every new `UNVERIFIED-IN-SANDBOX` item introduced in future prompts **MUST** be appended to the table above and linked from `docs/22-progress/STATUS_LEDGER.md`.
- The `unverified-tracker` job in `.github/workflows/ci.yml` audits this table on every push and PR and fails with a report of every row whose `Status` is not `VERIFIED` or `VERIFIED-VIA-CI`.
- Real-device iOS Safari + Android Chrome PWA Add-to-Home-Screen verification (8f-1 reader gap #2) requires physical hardware and remains tracked in `docs/22-progress/STATUS_LEDGER.md`.
