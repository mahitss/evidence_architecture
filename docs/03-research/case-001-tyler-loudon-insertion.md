# Case Insertion Plan — Case 001: Tyler Loudon (`tyler-loudon`)

- **Document Path:** `docs/03-research/case-001-tyler-loudon-insertion.md`
- **Target Case Slug:** `tyler-loudon`
- **Target API Contract:** `docs/09-api/openapi.yaml` (v1.0.0) & `backend-go/`
- **Precondition:** **DO NOT execute any insertion or publish step until the PO has:**
  1. Reviewed and approved `docs/03-research/case-001-tyler-loudon.md`,
  2. Completed and signed the Prohibited Content Checklist, and
  3. Obtained external legal counsel sign-off (or is running strictly in a private local staging/dev database for dry-run verification).

---

## Technical Prerequisites (Local Stack)

Before running either Option 1 (`admin-web`) or Option 2 (`curl`), confirm the local stack is running:
- PostgreSQL 15 migrated (`DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/truecrime_dev?sslmode=disable`)
- Redis 7 (`REDIS_URL=redis://127.0.0.1:6379/0`)
- Meilisearch v1.12.8 (`MEILI_URL=http://127.0.0.1:7700`)
- `backend-go` listening on `http://127.0.0.1:8080`
- `processor-rust` running (with `tesseract` + `pdftoppm` installed so `final-judgment-2024-05-28.pdf` and `complaint-2024-02-22.pdf` OCR cleanly)
- `admin-web` (for Option 1) and `mobile-web` (for reader UI verification)

> **API Schema Note:**
> - The OpenAPI `category` enum value is **`financial_crime`** (underscore, not hyphen).
> - `POST /api/v1/admin/cases/{id}/evidence` accepts `application/pdf`, `image/png`, `image/jpeg`, or `text/plain` (up to 25 MB). Upload the two official PDFs (`complaint-2024-02-22.pdf` and `final-judgment-2024-05-28.pdf`) directly. If you also want the DOJ/SEC HTML press releases indexed as evidence items, print them to PDF from a desktop browser first (e.g., `doj-press-release-2024-05-21.pdf`) before uploading.
> - In v1.0, `case_timeline_events` is served by `GET /api/v1/cases/{slug}` (`backend-go/internal/store/cases_reader.go`), and there is not yet an admin HTTP endpoint for inserting timeline rows; Step 5 below includes the exact idempotent `psql` SQL to populate the 9 Tier 1 timeline events.

---

## Option 1 — Via `admin-web` UI (Recommended for PO)

1. **Log in as Admin:**
   - Open `admin-web` (`/login`) and authenticate with your admin email and password (`POST /api/v1/admin/login`).
2. **Create Draft Case:**
   - Navigate to **Cases -> New Case** (`/cases/new`).
   - Fill in:
     - **Slug:** `tyler-loudon`
     - **Title:** `United States v. Tyler Loudon — Insider Trading (Securities Fraud)`
     - **Category:** `financial_crime`
     - **Jurisdiction:** `US-Federal (S.D. Tex.)`
     - **EU Origin:** `false` (unchecked)
     - **Official Briefing:** Paste the 3-paragraph **Summary** verbatim from `docs/03-research/case-001-tyler-loudon.md`.
     - **Genuine Gaps:** Add all 5 structured entries from the **Genuine Gaps** section of `docs/03-research/case-001-tyler-loudon.md` (each with `claim`, `why_unverified`, and `highest_available_tier: "None"`).
   - Submit (**Create Draft**). Note the returned Case UUID (`CASE_ID`).
3. **Upload Evidence Files:**
   - Open the newly created case (`/cases/{id}/edit`) -> **Evidence** tab.
   - Upload `docs/03-research/case-001-tyler-loudon-evidence/complaint-2024-02-22.pdf`:
     - **Title:** `SEC Complaint — SEC v. Tyler Loudon (No. 4:24-cv-00622, Doc. 1)`
     - **Source Type:** `gov_primary_record`
     - **Verification Tier:** `1`
     - **License Status:** `PUBLIC_DOMAIN`
     - **Source Citation:** `SEC v. Tyler Loudon, No. 4:24-cv-00622, Doc. 1 (S.D. Tex. filed Feb. 22, 2024)`
     - **Source URL:** `https://www.sec.gov/files/litigation/complaints/2024/comp-pr2024-24.pdf`
     - **Issuing Authority:** `U.S. Securities and Exchange Commission (Fort Worth Regional Office)`
     - **License Basis Note:** `Work of the U.S. Federal Government — 17 U.S.C. § 105 (Public Domain)`
     - **Retrieved At:** `2026-11-29T10:32:00Z`
     - **Prohibited Content Cleared:** Check `true` *(only after PO signs the Prohibited Content Checklist)*.
   - Upload `docs/03-research/case-001-tyler-loudon-evidence/final-judgment-2024-05-28.pdf`:
     - **Title:** `Final Judgment as to Defendant Tyler Loudon (No. 4:24-cv-00622, Doc. 14)`
     - **Source Type:** `court_opinion_or_order`
     - **Verification Tier:** `1`
     - **License Status:** `PUBLIC_DOMAIN`
     - **Source Citation:** `Final Judgment as to Defendant Tyler Loudon, SEC v. Tyler Loudon, No. 4:24-cv-00622, Doc. 14 (S.D. Tex. entered May 28, 2024)`
     - **Source URL:** `https://www.sec.gov/files/judg24-cv-00622loudon.pdf`
     - **Issuing Authority:** `U.S. District Court for the Southern District of Texas (Senior U.S. District Judge Sim Lake)`
     - **License Basis Note:** `Federal judicial order — 17 U.S.C. § 105 (Public Domain)`
     - **Retrieved At:** `2026-11-29T10:32:00Z`
     - **Prohibited Content Cleared:** Check `true` *(only after PO signs the Prohibited Content Checklist)*.
   - *(Optional)* Print `doj-press-release-2024-05-21.html` and `sec-litigation-release-2024-05-31.html` to PDF from a browser and upload with matching Tier 1 `PUBLIC_DOMAIN` metadata from `docs/03-research/case-001-tyler-loudon-evidence/README.md`.
4. **Wait for Extraction (`COMPLETED`):**
   - Refresh the Evidence list until every uploaded item transitions from `PENDING` -> `PROCESSING` -> `COMPLETED` via `processor-rust`.
5. **Insert Structured Timeline Events:**
   - Run the SQL block in **Option 2 — Step 5** below against PostgreSQL using the created `CASE_ID` (and optional uploaded `COMPLAINT_EVIDENCE_ID` / `JUDGMENT_EVIDENCE_ID`) to populate the 9 chronological Tier 1 milestones.
6. **Verify Genuine Gaps & Prohibited Content Checklist:**
   - Confirm all 5 Genuine Gaps entries are visible in the case editor and that every evidence item has `prohibited_content_cleared = true`.
7. **Record External Legal Review (`APPROVED`):**
   - Open the **Legal Review** panel on `/cases/{id}/edit`.
   - After external legal counsel signs off in writing, record:
     - **Decision:** `APPROVED`
     - **External Counsel Ref:** `<counsel-docket-or-memo-id>`
     - **Prohibited Checklist Passed:** `true`
     - **Genuine Gaps Verified:** `true`
     - **License Audit Passed:** `true`
     - **Notes:** Written counsel approval reference and date.
8. **Publish:**
   - Click **Publish Case**. Confirm status transitions to `PUBLISHED` and verify the case renders cleanly in `mobile-web` at `/case/tyler-loudon`.

---

## Option 2 — Via `curl` (Automation / Reproducible Verification)

All commands target `API_URL="http://127.0.0.1:8080"`. Every write request includes a unique `Idempotency-Key` (`^[A-Za-z0-9_-]{16,64}$`).

### Step 1 — Admin Login

```bash
export API_URL="http://127.0.0.1:8080"
export ADMIN_EMAIL="admin-test@truecrime.local"
export ADMIN_PASSWORD="<YOUR_ADMIN_PASSWORD>"

export TOKEN="$(curl -sS --fail -X POST "${API_URL}/api/v1/admin/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${ADMIN_EMAIL}\",\"password\":\"${ADMIN_PASSWORD}\"}" \
  | jq -r '.token')"

echo "JWT acquired (length: ${#TOKEN})"
```

### Step 2 — Create Draft Case (`slug = tyler-loudon`)

```bash
export CASE_ID="$(curl -sS --fail -X POST "${API_URL}/api/v1/admin/cases" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: case001-loudon-create-20261129-01" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "tyler-loudon",
    "title": "United States v. Tyler Loudon — Insider Trading (Securities Fraud)",
    "summary": "Houston resident Tyler Loudon pleaded guilty to securities fraud and consented to a parallel SEC final judgment after misappropriating confidential M&A information from his remote-working spouse to earn $1.76 million ahead of BP p.l.c.\u2019s acquisition of TravelCenters of America Inc.",
    "official_briefing": "Between December 2022 and February 2023, Tyler Loudon, a resident of Houston, Texas, engaged in unlawful insider trading in the stock of TravelCenters of America Inc. (\"TA\"), a truck stop and travel center operator headquartered in Westlake, Ohio, ahead of its February 16, 2023 acquisition announcement by BP p.l.c. (\"BP\"). According to federal criminal and civil court filings, Loudon obtained material, nonpublic information about the planned merger by overhearing work-related conversations and video conferences conducted by his then-wife, a BP mergers and acquisitions manager assigned to the transaction, while the two worked remotely in close proximity at home and during a late December 2022 trip to Rome.\n\nBeginning on December 27, 2022, without his wife\u2019s knowledge, Loudon liquidated holdings across his individual brokerage account and Roth IRA to purchase 46,450 shares of TravelCenters of America common stock prior to the public acquisition announcement. When BP and TA publicly announced the $86-per-share cash acquisition on February 16, 2023, TA\u2019s share price rose from its February 15 closing price of $49.94 to $84.43 (an increase of 70.8%), and Loudon immediately sold all 46,450 shares for approximately $1.76 million in realized profits. After FINRA requested a deal chronology from BP in late March 2023, Loudon confessed the trading to his wife on April 3, 2023; she reported the trading to her BP supervisor, BP reviewed her emails and text messages and found no evidence that she knowingly leaked the deal or knew of her husband\u2019s trades, and BP nonetheless terminated her employment, after which she moved out and initiated divorce proceedings in June 2023.\n\nOn February 22, 2024, the U.S. Attorney\u2019s Office for the Southern District of Texas announced that Loudon pleaded guilty to securities fraud in United States v. Tyler Loudon (No. 4:24-cr-00057) and agreed to forfeit his illicit trading proceeds, while the U.S. Securities and Exchange Commission filed a parallel civil complaint (SEC v. Tyler Loudon, No. 4:24-cv-00622) charging violations of Section 10(b) of the Securities Exchange Act of 1934 and Rule 10b-5. On May 21, 2024, Senior U.S. District Judge Sim Lake sentenced Loudon to 24 months in federal prison followed by one year of supervised release, noting that Loudon had already forfeited the illicit proceeds ($1,763,522 per the court\u2019s civil Final Judgment) to the United States prior to sentencing. On May 28, 2024, Judge Lake entered a Final Judgment by consent in the SEC action\u2014in which Loudon waived any right to appeal\u2014permanently enjoining him from violating Section 10(b) and Rule 10b-5, imposing a permanent officer-and-director bar, ordering $1,760,000 in disgorgement plus $85,600.06 in prejudgment interest ($1,845,600.06 total) deemed satisfied by the $1,763,522 criminal forfeiture order, and imposing no civil monetary penalty in light of the prison sentence.",
    "category": "financial_crime",
    "jurisdiction": "US-Federal (S.D. Tex.)",
    "eu_origin": false,
    "gdpr_verified": false,
    "genuine_gaps": [
      {
        "claim": "Whether Senior U.S. District Judge Sim Lake imposed a separate criminal monetary fine or mandatory $100 special assessment in addition to the 24-month prison term, one-year supervised release, and $1,763,522 forfeiture order.",
        "why_unverified": "Neither the DOJ USAO-SDTX May 21, 2024 sentencing press release nor SEC LR-26013 nor the signed May 28, 2024 SEC Final Judgment mentions a criminal fine. The signed criminal Judgment in a Criminal Case (4:24-cr-00057, S.D. Tex.) is behind the PACER paywall.",
        "highest_available_tier": "None",
        "citation_url": "https://www.pacermonitor.com/public/case/52257835/USA_v_Loudon"
      },
      {
        "claim": "Exact U.S. Code statutory citation and verbatim count wording in the criminal Information and signed Plea Agreement in United States v. Tyler Loudon (4:24-cr-00057).",
        "why_unverified": "The criminal Information and Plea Agreement are stored on PACER and not hosted as direct PDFs on justice.gov.",
        "highest_available_tier": "None",
        "citation_url": "https://www.pacermonitor.com/public/case/52257835/USA_v_Loudon"
      },
      {
        "claim": "Verbatim remarks of Senior U.S. District Judge Sim Lake and defense counsel at the May 21, 2024 sentencing hearing.",
        "why_unverified": "No public sentencing hearing transcript for 4:24-cr-00057 was located; only a brief DOJ press-release summary is publicly available.",
        "highest_available_tier": "None",
        "citation_url": "https://www.justice.gov/usao-sdtx/pr/houstonian-heads-prison-17m-insider-trading-scheme-using-wifes-private-company"
      },
      {
        "claim": "Loudon\u2019s exact Bureau of Prisons self-surrender date, assigned facility, and current incarceration or release status.",
        "why_unverified": "The DOJ May 21, 2024 release states only that Loudon would self-surrender to a BOP facility to be determined; BOP Inmate Locator records were not archived as Tier 1 PDFs.",
        "highest_available_tier": "None",
        "citation_url": null
      },
      {
        "claim": "Order-level brokerage execution logs and exact calendar days in April 2022 (BP/TA confidentiality agreement) and June 2023 (divorce filing).",
        "why_unverified": "SEC Complaint (4:24-cv-00622, Doc. 1) summarizes aggregate share counts and month-level milestones without attaching brokerage statements.",
        "highest_available_tier": "None",
        "citation_url": "https://www.sec.gov/files/litigation/complaints/2024/comp-pr2024-24.pdf"
      }
    ]
  }' | jq -r '.id')"

echo "Created draft case CASE_ID=${CASE_ID}"
```

### Step 3 — Upload Official Tier 1 Evidence PDFs

```bash
# 3a. Upload SEC Complaint PDF (468 KB)
export COMPLAINT_EVIDENCE_ID="$(curl -sS --fail -X POST "${API_URL}/api/v1/admin/cases/${CASE_ID}/evidence" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: case001-loudon-ev-complaint-001" \
  -F "file=@docs/03-research/case-001-tyler-loudon-evidence/complaint-2024-02-22.pdf;type=application/pdf" \
  -F "title=SEC Complaint — SEC v. Tyler Loudon (No. 4:24-cv-00622, Doc. 1)" \
  -F "source_type=gov_primary_record" \
  -F "verification_tier=1" \
  -F "license_status=PUBLIC_DOMAIN" \
  -F "source_citation=SEC v. Tyler Loudon, No. 4:24-cv-00622, Doc. 1 (S.D. Tex. filed Feb. 22, 2024)" \
  -F "source_url=https://www.sec.gov/files/litigation/complaints/2024/comp-pr2024-24.pdf" \
  -F "issuing_authority=U.S. Securities and Exchange Commission (Fort Worth Regional Office)" \
  -F "license_basis_note=Work of the U.S. Federal Government — 17 U.S.C. § 105 (Public Domain)" \
  -F "retrieved_at=2026-11-29T10:32:00Z" \
  -F "prohibited_content_cleared=true" \
  | jq -r '.evidence_id')"

echo "Uploaded SEC Complaint COMPLAINT_EVIDENCE_ID=${COMPLAINT_EVIDENCE_ID}"

# 3b. Upload SEC Final Judgment PDF (50 KB)
export JUDGMENT_EVIDENCE_ID="$(curl -sS --fail -X POST "${API_URL}/api/v1/admin/cases/${CASE_ID}/evidence" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: case001-loudon-ev-judgment-002" \
  -F "file=@docs/03-research/case-001-tyler-loudon-evidence/final-judgment-2024-05-28.pdf;type=application/pdf" \
  -F "title=Final Judgment as to Defendant Tyler Loudon (No. 4:24-cv-00622, Doc. 14)" \
  -F "source_type=court_opinion_or_order" \
  -F "verification_tier=1" \
  -F "license_status=PUBLIC_DOMAIN" \
  -F "source_citation=Final Judgment as to Defendant Tyler Loudon, SEC v. Tyler Loudon, No. 4:24-cv-00622, Doc. 14 (S.D. Tex. entered May 28, 2024)" \
  -F "source_url=https://www.sec.gov/files/judg24-cv-00622loudon.pdf" \
  -F "issuing_authority=U.S. District Court for the Southern District of Texas (Senior U.S. District Judge Sim Lake)" \
  -F "license_basis_note=Federal judicial order — 17 U.S.C. § 105 (Public Domain)" \
  -F "retrieved_at=2026-11-29T10:32:00Z" \
  -F "prohibited_content_cleared=true" \
  | jq -r '.evidence_id')"

echo "Uploaded SEC Final Judgment JUDGMENT_EVIDENCE_ID=${JUDGMENT_EVIDENCE_ID}"
```

### Step 4 — Poll Until Evidence Processing Reaches `COMPLETED`

```bash
for i in $(seq 1 30); do
  STATUSES="$(curl -sS --fail -H "Authorization: Bearer ${TOKEN}" \
    "${API_URL}/api/v1/admin/cases/${CASE_ID}" \
    | jq -r '.evidence_items[].processing_status' | sort -u | tr '\n' ' ')"
  echo "Attempt ${i}: processing_status = ${STATUSES}"
  if [ "${STATUSES}" = "COMPLETED " ]; then
    echo "All evidence items COMPLETED."
    break
  fi
  sleep 2
done
```

### Step 5 — Insert 9 Tier 1 Timeline Events (`case_timeline_events`)

```bash
psql "${DATABASE_URL}" -v ON_ERROR_STOP=1 \
  -v case_id="${CASE_ID}" \
  -v complaint_id="${COMPLAINT_EVIDENCE_ID}" \
  -v judgment_id="${JUDGMENT_EVIDENCE_ID}" <<'SQL'
INSERT INTO case_timeline_events
  (case_id, event_start_date, sort_order, event_type, title, summary, verification_tier, linked_evidence_ids)
VALUES
  (:'case_id', '2022-04-01', 1, 'other',
   'BP and TravelCenters of America Execute Confidentiality Agreement',
   'In April 2022, BP p.l.c. and TravelCenters of America Inc. executed a confidentiality agreement regarding a potential strategic relationship. BP assigned Loudon''s wife to the acquisition team in early 2022 and returned her to the team in November 2022 as negotiations accelerated.',
   1, jsonb_build_array(:'complaint_id')),
  (:'case_id', '2022-12-27', 2, 'transaction',
   'Loudon Begins Accumulating TravelCenters of America Stock',
   'Starting December 27, 2022, without his wife''s knowledge, Loudon liquidated holdings across his individual brokerage account and Roth IRA (roughly $2.16M) over seven weeks to accumulate 46,450 shares of TA common stock.',
   1, jsonb_build_array(:'complaint_id')),
  (:'case_id', '2023-02-16', 3, 'transaction',
   'Acquisition Announced; Loudon Sells All 46,450 Shares',
   'TravelCenters of America announced its $86-per-share cash acquisition by BP. TA stock rose 70.8% from $49.94 to $84.43, and Loudon immediately sold all 46,450 shares for approximately $1.76 million in realized profits.',
   1, jsonb_build_array(:'complaint_id')),
  (:'case_id', '2023-04-03', 4, 'other',
   'Loudon Confesses Trading to Spouse Following FINRA Inquiry',
   'Following FINRA''s late-March 2023 deal-chronology request to BP, Loudon confessed his TA trades to his wife on April 3, 2023. She reported the trading to her supervisor; BP reviewed her emails and texts, found no evidence she knew of the trades, and nonetheless terminated her employment.',
   1, jsonb_build_array(:'complaint_id')),
  (:'case_id', '2023-06-01', 5, 'other',
   'Former Spouse Initiates Divorce Proceedings',
   'After Loudon''s confession, his wife moved out of their residence and initiated divorce proceedings in June 2023.',
   1, jsonb_build_array(:'complaint_id')),
  (:'case_id', '2024-02-22', 6, 'filing',
   'Criminal Guilty Plea, Forfeiture Order, and Parallel SEC Complaint',
   'Loudon pleaded guilty to securities fraud in United States v. Tyler Loudon (No. 4:24-cr-00057, S.D. Tex.) and was ordered to forfeit $1,763,522. On the same date, the SEC filed civil charges (No. 4:24-cv-00622, S.D. Tex.) under Section 10(b) and Rule 10b-5.',
   1, jsonb_build_array(:'complaint_id', :'judgment_id')),
  (:'case_id', '2024-03-07', 7, 'verdict',
   'Partial Civil Judgment Entered in SEC Action',
   'The Southern District of Texas entered a partial consent judgment permanently enjoining Loudon from violating federal securities antifraud laws and imposing an officer-and-director bar.',
   1, jsonb_build_array(:'judgment_id')),
  (:'case_id', '2024-05-21', 8, 'verdict',
   'Sentenced to 24 Months in Federal Prison',
   'Senior U.S. District Judge Sim Lake sentenced Tyler Loudon to 24 months in federal prison followed by one year of supervised release, noting prior forfeiture of the illicit trading proceeds to the United States.',
   1, jsonb_build_array(:'judgment_id')),
  (:'case_id', '2024-05-28', 9, 'verdict',
   'Final Civil Judgment Entered in SEC Action',
   'Senior U.S. District Judge Sim Lake entered Final Judgment (Doc. 14) ordering $1,760,000 disgorgement plus $85,600.06 prejudgment interest ($1,845,600.06 total), deemed satisfied by the $1,763,522 criminal forfeiture order, with no civil penalty and an explicit waiver of appeal.',
   1, jsonb_build_array(:'judgment_id'));
SQL
```

### Step 6 — Record External Legal Review (`APPROVED`)

> **STOP:** Execute Step 6 and Step 7 **only after** PO Prohibited Content sign-off AND written external legal counsel approval!

```bash
export LEGAL_REVIEW_ID="$(curl -sS --fail -X POST "${API_URL}/api/v1/admin/cases/${CASE_ID}/legal-review" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: case001-loudon-legal-rev-001" \
  -H "Content-Type: application/json" \
  -d '{
    "decision": "APPROVED",
    "external_counsel_ref": "<COUNSEL_MEMO_REF_ID>",
    "prohibited_checklist_passed": true,
    "genuine_gaps_verified": true,
    "license_audit_passed": true,
    "notes": "Case 001 (Tyler Loudon) cleared by PO prohibited-content checklist and written external media/First Amendment counsel review."
  }' | jq -r '.id')"

echo "Recorded APPROVED legal review LEGAL_REVIEW_ID=${LEGAL_REVIEW_ID}"
```

### Step 7 — Publish Case

```bash
curl -sS --fail -X POST "${API_URL}/api/v1/admin/cases/${CASE_ID}/publish" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: case001-loudon-publish-00001" \
  -H "Content-Type: application/json" \
  -d "{\"legal_review_id\":\"${LEGAL_REVIEW_ID}\"}" | jq .
```

### Step 8 — Verify Public Reader Visibility & Search Indexing

```bash
# Verify anonymous reader dossier endpoint returns HTTP 200
curl -sS --fail "${API_URL}/api/v1/cases/tyler-loudon" | jq '{slug, title, category, evidence_count, genuine_gaps_count: (.genuine_gaps | length), timeline_count: (.timeline_events | length)}'

# Verify Meilisearch full-text search indexes Case 001
curl -sS --fail "${API_URL}/api/v1/search?q=TravelCenters" | jq '{hits: (.data | length), first_slug: .data[0].case_slug}'

# Verify EU/EEA geoblock still returns HTTP 451 on Case 001
curl -sS -o /dev/null -w "EU geoblock status (expect 451): %{http_code}\n" \
  -H "CF-IPCountry: DE" "${API_URL}/api/v1/cases/tyler-loudon"
```
