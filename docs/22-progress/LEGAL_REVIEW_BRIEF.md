# External Legal Counsel Review Brief (Media / First Amendment Law)

> **Printable version:** `LEGAL_REVIEW_BRIEF.pdf` (attach this to email, not the `.md`)

- **Document Path:** `docs/22-progress/LEGAL_REVIEW_BRIEF.md`
- **Prepared By:** Product Owner (Solo Founder)
- **Target Counsel:** U.S. Media / First Amendment / Defamation & Copyright Attorney
- **Date:** 2026-11-29
- **Status:** READY TO SEND TO COUNSEL (Publication Gate — No Case May Publish Until Sign-Off)
- **Estimated Review Time & Budget:** **2–4 hours ($400–$1,000)** *(within the $1,000–$1,500 legal allocation in `PO_SCOPING_DECISIONS.md` #4)*

---

## 1. Application Overview (Two-Paragraph Description)

**Case Files** is a free, non-commercial-at-launch, mobile-first Progressive Web App (PWA) that publishes curated, strictly sourced public-record case dossiers—starting with 6 closed U.S. federal financial-crime prosecutions and 4 historical public-record cases. Unlike entertainment-oriented true-crime media, every factual claim in a Case Files dossier is mapped sentence-by-sentence to an official government or judicial record, assigned an explicit **Verification Tier (1–4)** and **License Status (`PUBLIC_DOMAIN`, `LICENSED`, or `RECREATED`)**, accompanied by a mandatory **"Genuine Gaps"** section disclosing what could not be verified from primary records, and paired with downloadable primary source PDFs (such as federal complaints, court judgments, and DOJ/SEC releases).

The application is operated by a solo founder (based in India, publishing U.S. federal public-record content), requires **no user accounts, no login, no cookies/analytics tracking, and no user-generated comments or theories** at launch (`ADR-007`, `ADR-009`), and proactively **geoblocks all 27 EU member states, 3 EEA states (`IS`, `LI`, `NO`), and the United Kingdom (`GB`, `UK`)** with `HTTP 451 Unavailable For Legal Reasons` (`ADR-008`, `ADR-021`). Readers can browse dossiers anonymously and submit anonymous factual-correction or takedown notices via a built-in form; an internal single-admin console enforces a mandatory legal-review database gate before any case can transition to `PUBLISHED` and provides an emergency kill-switch that retracts a published case from public view and search within 60 seconds.

---

## 2. Legal Posture

1. **Copyright & Public Domain (`17 U.S.C. § 105`):** Primary documents hosted on Case Files for launch financial-crime dossiers are exclusively works of the U.S. federal government authored by federal officers or courts (DOJ press releases, SEC complaints and litigation releases, signed federal court final judgments), which are ineligible for U.S. copyright protection under `17 U.S.C. § 105`. Any non-federal or copyrighted material must carry an explicit archived written permission (`LICENSED` with mandatory `license_record_id`) or be an original in-house factual diagram/paraphrase (`RECREATED`, watermarked and linked to Tier 1/2 sources) or fair-use citation link (never scraping or mirroring full news articles).
2. **Defamation & Fair Report Privilege:** Dossiers rely on official federal judicial proceedings and enforcement records, report dispositions accurately without editorializing, explicitly distinguish convictions/guilty pleas from mere allegations or no-admit/no-deny settlements, preserve conflicting official figures side-by-side without silently editing, and prohibit naming accused-not-convicted persons as guilty.
3. **Privacy & Territorial Scope:** At launch, the site publishes **zero EU-origin cases**, stores **zero reader accounts or tracking PII** (only optional `contact_email` voluntarily submitted on a correction form), prohibits living victims' identifying PII and graphic crime-scene/autopsy media, and enforces Cloudflare-backed EU/EEA/UK geoblocking (`HTTP 451`) to avoid targeting EU/UK data subjects under GDPR/UK GDPR.

---

## 3. Specific Items for Counsel Review (5 Items Only)

### Item 1 — In-App Legal Disclaimer Template (Verbatim Visible Copy)

Rendered inline on the reader PWA's public About page (`mobile-web/src/routes/About.tsx`, route `/about`):

> *"This app presents factual information from public sources including U.S. government press releases, court filings, and (where explicitly licensed) third-party materials. Each piece of evidence is labeled with its verification tier and license status — see the 'SOURCE & LICENSING' panel on any evidence item."*
>
> *"This app is a research and educational tool. It does not accuse any person of a crime. Where a criminal conviction has been obtained, the fact of that conviction is a matter of public record. Where charges have been filed but no conviction obtained, this app does not name any individual as guilty — no such content is present in any published case."*
>
> *"If you believe any content is inaccurate or should be corrected or removed, please use the correction form. Corrections are reviewed by our team within [X business days] and we will publish a public correction where warranted."*
>
> *"No images of crime scenes, autopsies, or living victims are used. Evidence items are limited to documents, government records, and (where licensed) permitted media. If you are a rights holder and believe your material has been used incorrectly, contact us via the correction form."*

**Specific Questions for Counsel on Item 1:**
- Please review and redline this inline disclaimer on `/about` (`mobile-web/src/routes/About.tsx`) to strengthen Fair Report Privilege, non-advice, and non-affiliation (with DOJ/SEC/courts) language.
- Please advise on the appropriate value for `[X business days]` (e.g., 5 business days) and whether we should add a short sentence noting the archive is not offered in the EU/EEA/UK per `ADR-008`.

### Item 2 — Public Correction & Takedown Process

Implemented at `/correction` (`mobile-web/src/routes/CorrectionForm.tsx`) backed by `POST /api/v1/corrections`:
- **Submission:** Anonymous public form (no account required). Fields: `case_slug` (required), `description` (20–2,000 characters, required), `contact_email` (optional), plus hidden anti-spam honeypot field.
- **Abuse Controls:** Rate-limited to `3 requests/hour` per IP (`HTTP 429` with retry countdown) and `Idempotency-Key` deduplication (24 hours). Returns a `ticket_id` on screen (no automated outbound email in v1.0).
- **Editorial Triage & Retraction:** Submissions enter the private admin queue (`admin-web` `/corrections`) with statuses (`OPEN`, `IN_REVIEW`, `RESOLVED`, `SPAM_DISMISSED`), logged in an append-only PostgreSQL `audit_log`. If a legal, privacy, sealed-record, or defamation issue is confirmed, the founder executes one-click **Retract Case** (`POST /api/v1/admin/cases/{id}/retract`), which removes the dossier from public API and Meilisearch within **60 seconds**.

**Specific Questions for Counsel on Item 2:**
- Does this correction/retraction workflow sufficiently support defamation mitigation / retraction-statute good faith and copyright/sealed-record takedown response?
- Should we display a dedicated public legal/DMCA email address alongside the web form (e.g., `corrections@<domain>`) and state an explicit target review SLA (e.g., 5 business days)?

### Item 3 — Sample Case Dossier: Case 001 (*Tyler Loudon*, Insider Trading)

Full research dossier and evidence package attached from:
- `docs/03-research/case-001-tyler-loudon.md`
- `docs/22-progress/case-001-REVIEW_REQUEST.md`
- `docs/03-research/case-001-tyler-loudon-evidence/` (6 federal government public-domain PDFs: SEC Complaint `4:24-cv-00622` Doc. 1, signed SEC Final Judgment `4:24-cv-00622` Doc. 14, SEC Press Release `2024-24`, SEC Litigation Release `LR-26013`, DOJ USAO-SDTX Feb. 22, 2024 Plea Release, and DOJ USAO-SDTX May 21, 2024 Sentencing Release).

**Key Facts & Specific Legal Question on Case 001:**
- Single defendant (**Tyler Loudon**), closed federal criminal & civil insider-trading case (`4:24-cr-00057` & `4:24-cv-00622`, S.D. Tex.), pleaded guilty, sentenced May 21, 2024 to 24 months federal prison + 1 year supervised release + `$1,763,522` criminal forfeiture; consented to civil Final Judgment with explicit waiver of appeal.
- **Uncharged Former Spouse Attribution Check:** None of the 6 federal filings name Loudon's former spouse (she is referred to strictly as his "wife" / "spouse" / "BP M&A manager"). Our dossier **never names her**, explicitly quotes the SEC Complaint finding that *"BP reviewed Loudon's wife's emails and texts, finding no evidence that she knowingly leaked the acquisition to Loudon or otherwise knew of her husband's trading,"* and flags a loose remark in the DOJ sentencing press release so no reader misattributes culpability to her.
- **Question for Counsel:** Does Case 001 present any defamation, false-light, private-facts, or Fair Report Privilege risk regarding either Tyler Loudon (convicted defendant) or his unnamed former spouse, or any concern with hosting the 6 verbatim federal government PDFs?

### Item 4 — Evidence Integrity Specification (`docs/02-requirements/EVIDENCE_INTEGRITY_SPEC.md`)

Attached in full (`docs/02-requirements/EVIDENCE_INTEGRITY_SPEC.md`), defining:
- **4 Verification Tiers:** Tier 1 (Primary Legal Record — sole tier eligible for "Official Briefing"), Tier 2 (Direct Subject Statement), Tier 3 (Journalistic Paraphrase — citation/link only, never scraped), Tier 4 (Marketing/Bio/Self-Description).
- **3 License Statuses:** `PUBLIC_DOMAIN`, `LICENSED` (mandatory `license_record_id`), `RECREATED` (mandatory watermark + source link; blocked from Tier 3/4 with `HTTP 422`).
- **Mandatory "Genuine Gaps" Disclosure:** Every published case MUST disclose unverified claims/sealed filings (database/API blocks publishing without at least one Genuine Gap entry).
- **Conflicting Sources Rule:** Never average or silently overwrite competing official figures; display side-by-side with attribution.
- **6-Category Zero-Tolerance Prohibited Content List:** (1) raw autopsy/medical-examiner photos, (2) living victims' PII without consent, (3) labeling accused-not-convicted persons as guilty, (4) crime-scene gore/graphic violence, (5) unlicensed third-party copyrighted works/paywalled articles, (6) unverified EU-origin personal data at launch.

**Specific Question for Counsel on Item 4:** Are there any material legal blind spots in our Verification Tier matrix or Prohibited Content categories for U.S. financial-crime and historical public-record dossiers?

### Item 5 — Third-Party PACER / Docket Exhibit Constraint (PO Decision Q5)

Because litigants frequently attach private copyrighted works (corporate slide decks, private photographs, emails, consultant reports) as exhibits to public federal court dockets, our database and API enforce a **hard technical block** (`EVIDENCE_INTEGRITY_SPEC.md` §2):
```sql
CONSTRAINT chk_no_public_domain_third_party_exhibit
  CHECK (NOT (source_type = 'third_party_exhibit' AND license_status = 'PUBLIC_DOMAIN'))
```
Third-party docket exhibits can NEVER be tagged `PUBLIC_DOMAIN` solely because they were filed on PACER; they may only be (1) cited indirectly via a Tier 1 judge's opinion/order, (2) hosted with an explicit written `LICENSED` grant, or (3) `RECREATED` as an original factual diagram/paraphrase.

**Specific Question for Counsel on Item 5:** Does this Q5 rule adequately protect against copyright infringement claims (`17 U.S.C. § 504`) when sourcing from federal court dockets?

---

## 4. Explicitly OUT of Scope (To Control Legal Fees)

To keep this engagement tightly focused within **2–4 hours**, the following items are **explicitly excluded** from this review:
1. **Future Cases (Cases 002 through 010+):** Only Case 001 (*Tyler Loudon*) is under review now; future dossiers will follow the approved template and rules.
2. **Full Terms of Service (ToS):** Deferred until counsel confirms whether a short disclaimer + correction policy suffices for an anonymous, read-only MVP with no user accounts or payments.
3. **Full Privacy Policy & India DPDP Act 2023 Audit:** The MVP collects no user accounts, cookies, or analytics; full Privacy Policy / DPDP compliance review is deferred until v1.1 (when user accounts or subscriptions are evaluated).
4. **Entity Formation, Tax, Trademark, or Subscription/Billing Legal Advice:** Out of scope for this review.
5. **DMCA Designated Agent Registration Filing:** Founder can file the $6 Copyright Office designation separately if counsel recommends it.

---

## 5. Estimated Lawyer Time & Fee Envelope

- **Target Scope:** Focused pre-publication review of 1 short disclaimer, 1 correction flow, 1 concise 155-line closed federal insider-trading dossier (all Tier 1 federal filings), 1 Evidence Integrity policy (131 lines), and 1 copyright guardrail (Q5).
- **Estimated Time:** **2–4 hours**
- **Target Fee Envelope:** **$400–$1,000** (flat fee or capped hourly; fits comfortably within the Product Owner's `$1,000–$1,500` legal budget ceiling in `PO_SCOPING_DECISIONS.md` #4).

---

## 6. Deliverables Needed From Counsel

Please provide a concise written memo (email or PDF) containing these **four deliverables**:

1. **Approved / Redlined Disclaimer Template:** Final public-facing disclaimer text (including recommended `[X business days]` review SLA) ready to update the inline Legal & Editorial Disclaimer rendered on `/about` (`mobile-web/src/routes/About.tsx`).
2. **Correction & Takedown Workflow Sign-Off:** Confirmation (or specific redlines) on the `/correction` form copy, whether to publish a dedicated `corrections@<domain>` / DMCA email address, and a recommended review SLA.
3. **Case 001 (*Tyler Loudon*) Publication Sign-Off:** Written approval to publish Case 001 and its 6 public-domain federal PDFs—or specific factual, attribution, or redaction changes required (especially regarding the unnamed former spouse).
4. **Policy & Guardrail Risk Check:** Short confirmation (or bulleted list of any critical legal gaps) on `EVIDENCE_INTEGRITY_SPEC.md`, the Q5 third-party docket exhibit constraint, and our `ADR-008` EU/EEA/UK `HTTP 451` geoblock posture.
