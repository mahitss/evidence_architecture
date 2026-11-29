# PO Review Package — Case 001: Tyler Loudon (`tyler-loudon`)

- **Document Path:** `docs/22-progress/case-001-REVIEW_REQUEST.md`
- **Prepared:** `2026-11-29`
- **Status:** **READY FOR PO REVIEW & PROHIBITED-CONTENT SIGN-OFF (NOT INSERTED, NOT PUBLISHED)**

---

## 1. Case Selected & Rationale

- **Case:** *United States v. Tyler Loudon* (Criminal No. `4:24-cr-00057`, S.D. Tex.) and parallel *Securities and Exchange Commission v. Tyler Loudon* (Civil Action No. `4:24-cv-00622`, S.D. Tex.)
- **Crime Type:** Insider Trading (Securities Fraud — Section 10(b) / Rule 10b-5)
- **Why Selected (PO Approval of Candidate 1):**
  - Single U.S. defendant (Houston, Texas; `eu_origin = false`, zero EU/EEA GDPR scope).
  - Both criminal and parallel SEC civil actions reached final disposition in May 2024 (guilty plea Feb. 22, 2024; sentenced May 21, 2024 to 24 months federal prison + 1 year supervised release + `$1,763,522` criminal forfeiture; SEC consent Final Judgment entered May 28, 2024 with explicit appeal waiver).
  - Strong, directly verifiable Tier 1 federal government primary record (`17 U.S.C. § 105` `PUBLIC_DOMAIN`): two court-stamped PDFs (`comp-pr2024-24.pdf`, `judg24-cv-00622loudon.pdf`), two SEC releases (`2024-24`, `LR-26013`), and two DOJ USAO-SDTX releases (Feb. 22, 2024 and May 21, 2024).

### Important Factual Verification Catch for PO

- **No Tier 1 Source Confirms a `$10,000` Criminal Fine:** During Phase B verbatim review of the May 21, 2024 DOJ USAO-SDTX sentencing press release, SEC Litigation Release `LR-26013`, and Judge Sim Lake's signed May 28, 2024 Final Judgment, **none of those Tier 1 documents mention a `$10,000` fine** (they confirm `24 months` prison, `1 year` supervised release, and `$1,763,522` criminal forfeiture / `"$1.7 million"`). Per the Evidence Integrity contract, no unverified fine was inserted into the Summary; the absence of the PACER criminal judgment is explicitly disclosed as **Genuine Gap #1**.

---

## 2. Deliverables Paths

| Artifact | Path | Purpose |
|---|---|---|
| Canonical Research Doc (B1 + B4) | `docs/03-research/case-001-tyler-loudon.md` | 3-paragraph factual Summary, Charges & Outcome, 8-for-8 sentence-to-Tier-1 traceability, 9-event Timeline, 5 Genuine Gaps, Prohibited Content Checklist, Legal Review Readiness |
| Evidence Folder Manifest (B2) | `docs/03-research/case-001-tyler-loudon-evidence/README.md` | Manifest of all 6 downloaded files with SHA-256 hashes, URLs, access date, `PUBLIC_DOMAIN` basis, Tier 1 tags, and ADR-017/018 extraction notes |
| SEC Complaint PDF (B2) | `docs/03-research/case-001-tyler-loudon-evidence/complaint-2024-02-22.pdf` | Official SEC filing (`4:24-cv-00622`, Doc. 1, 7 pages, `478,588 bytes`, `%PDF-1.6`) |
| SEC Final Judgment PDF (B2) | `docs/03-research/case-001-tyler-loudon-evidence/final-judgment-2024-05-28.pdf` | Court-stamped Final Judgment signed by Judge Sim Lake (`4:24-cv-00622`, Doc. 14, 3 pages, `50,791 bytes`, `%PDF-1.6`) |
| SEC Press Release HTML (B2) | `docs/03-research/case-001-tyler-loudon-evidence/sec-press-release-2024-02-22.html` | Official SEC PR `2024-24` (`64,815 bytes`) |
| SEC Litigation Release HTML (B2) | `docs/03-research/case-001-tyler-loudon-evidence/sec-litigation-release-2024-05-31.html` | Official SEC `LR-26013` (`66,190 bytes`) |
| DOJ Plea Release HTML (B2) | `docs/03-research/case-001-tyler-loudon-evidence/doj-press-release-2024-02-22.html` | Verbatim DOJ USAO-SDTX Feb. 22, 2024 release (`110,079 bytes`, archived via Wayback snapshot due to Akamai JS bot challenge on `curl`) |
| DOJ Sentencing Release HTML (B2) | `docs/03-research/case-001-tyler-loudon-evidence/doj-press-release-2024-05-21.html` | Verbatim DOJ USAO-SDTX May 21, 2024 release (`111,844 bytes`, archived via Wayback snapshot due to Akamai JS bot challenge on `curl`) |
| Insertion Plan (B3) | `docs/03-research/case-001-tyler-loudon-insertion.md` | Step-by-step `admin-web` UI guide (Option 1) and exact `curl` + `psql` automation commands (Option 2) |
| PO Review Request (D) | `docs/22-progress/case-001-REVIEW_REQUEST.md` | This review package |

---

## 3. Verification Results (C1–C5)

| Check | Result | Verified Evidence |
|---|---|---|
| **C1 — Source URLs Live (`HTTP 200`)** | **PASS** *(with PacerMonitor rate-limit note)* | All 6 primary U.S. government URLs returned `HTTP 200` in C1: `comp-pr2024-24.pdf` (`200`), `judg24-cv-00622loudon.pdf` (`200`), `sec.gov/newsroom/press-releases/2024-24` (`200`), `sec.gov/enforcement-litigation/litigation-releases/lr-26013` (`200`), DOJ Feb. 22 release (`200`), DOJ May 21 release (`200`). Both PacerMonitor secondary docket URLs (`52257835`, `52420478`) returned `HTTP 200` (`20,963` and `23,329` bytes) during Phase A verification and returned `HTTP 429` (temporary rate-limit on repeat datacenter IP probes) during C1 re-check. |
| **C2 — Downloaded PDFs Valid** | **PASS** | `complaint-2024-02-22.pdf` (`478,588 bytes`, `%PDF-1.6`, SHA-256 `aad0bcd3...3766`) and `final-judgment-2024-05-28.pdf` (`50,791 bytes`, `%PDF-1.6`, SHA-256 `49cc4d37...31ec`) verified non-zero with valid PDF headers; all 4 HTML releases verified `64 KB – 111 KB` containing verbatim case text. |
| **C3 — Summary Claim Traceability** | **PASS** | All `8` sentences in `## Summary` map 1-to-1 to `8` numbered Tier 1 entries in `## Evidence Sources` (`Summary sentences=8`, `Mapped claims=8`, `Match=True`). |
| **C4 — Genuine Gaps Non-Empty & Specific** | **PASS** | `5` concrete, specific Genuine Gaps documented (PACER criminal judgment/fine, exact criminal Information U.S.C. section, sentencing transcript, BOP facility/release status, and brokerage trade-log / month-only date granularity). |
| **C5 — Prohibited Content & PII Audit** | **PASS** | Visual page-by-page audit of all 10 PDF pages + verbatim audit of both DOJ press releases and both SEC releases confirmed: **(1) Tyler Loudon's former wife is NOT named in any DOJ or SEC document**, **(2) no other individuals are named as co-conspirators**, **(3) SEC Complaint ¶ 15 explicitly clears the former spouse of knowing involvement**, and **(4) zero autopsy/gore/victim PII/third-party copyright issues exist**. |

---

## 4. Legal Checklist Status

- **Automated & Researcher Pre-Audit:** Complete (`ALL 6 ITEMS` Tier 1 `PUBLIC_DOMAIN`, zero prohibited content found, 5 Genuine Gaps documented).
- **Items Requiring PO Manual Signature (in `docs/03-research/case-001-tyler-loudon.md` -> `## Prohibited Content Check`):**
  1. `[ ]` No autopsy images or medical examiner photographs
  2. `[ ]` No uncharged persons named as guilty
  3. `[ ]` No living victim PII
  4. `[ ]` No crime-scene gore or graphic violence
  5. `[ ]` No unlicensed third-party copyrighted works or third-party PACER exhibits marked `PUBLIC_DOMAIN`
  6. `[ ]` No unverified EU-origin personal data
  7. PO Reviewer name + Sign-Off Date line
- **External Legal Counsel Gate (`PO_SCOPING_DECISIONS.md` #4):** **STILL OPEN** — template disclaimer and Case 001 require written sign-off from external media/First Amendment counsel before public publication (`POST /api/v1/admin/cases/{id}/legal-review` -> `APPROVED` -> `POST /publish`).

---

## 5. Required PO Review Actions Before Insertion

1. **Read the canonical research document:** `docs/03-research/case-001-tyler-loudon.md` (including the 4 attributed minor Tier 1 discrepancies and the `$10,000` fine verification catch).
2. **Approve the 3-paragraph Summary** as factual, third-person, and free of editorializing.
3. **Complete and sign the Prohibited Content Checklist** in `docs/03-research/case-001-tyler-loudon.md`.
4. **Confirm the 5 Genuine Gaps disclosures** are acceptable and complete.
5. **THEN attempt insertion via `admin-web` (or `curl`)** following `docs/03-research/case-001-tyler-loudon-insertion.md` — keeping the case in `DRAFT` / `IN_REVIEW` until external legal counsel sign-off is recorded.
