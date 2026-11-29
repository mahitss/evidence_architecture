# Evidence Package Manifest — Case 001: Tyler Loudon (`tyler-loudon`)

- **Folder Path:** `docs/03-research/case-001-tyler-loudon-evidence/`
- **Access Date:** `2026-11-29`
- **Governing Contract:** `docs/02-requirements/EVIDENCE_INTEGRITY_SPEC.md`
- **PII / Prohibited Content Audit:** Every PDF page (10 pages total across `complaint-2024-02-22.pdf` and `final-judgment-2024-05-28.pdf`) and every HTML release was audited on `2026-11-29`. None of the files name Tyler Loudon's former wife or any uncharged co-conspirator.

---

## Downloaded Evidence Files

| Filename | Format / Size | SHA-256 Hash | Canonical Source URL | Access Date | `source_type` | `verification_tier` | `license_status` | Notes / Ingestion Guidance |
|---|---|---|---|---|---|---|---|---|
| `complaint-2024-02-22.pdf` | `application/pdf` (`%PDF-1.6`, 468 KB, 7 pages) | `aad0bcd3b01ce6f5f9d0e97b42dca1eeb9b4d84d447ac779de812100a8a33766` | `https://www.sec.gov/files/litigation/complaints/2024/comp-pr2024-24.pdf` | `2026-11-29` | `gov_primary_record` | `1` | `PUBLIC_DOMAIN` | Direct official SEC filing (*SEC v. Tyler Loudon*, No. `4:24-cv-00622`, Doc. 1, S.D. Tex.). **Uploadable directly to Admin API.** *ADR-018 note:* Uses embedded custom font encoding without a standard ToUnicode CMap; basic text extraction yields garbled glyphs, so `processor-rust` OCR fallback (ADR-017) or future `pdfium` (ADR-018) is recommended for full search indexing. |
| `final-judgment-2024-05-28.pdf` | `application/pdf` (`%PDF-1.6`, 50 KB, 3 pages) | `49cc4d3730b9e677d257e883f15253a86034172a7347eab8a417a9d7524731ec` | `https://www.sec.gov/files/judg24-cv-00622loudon.pdf` | `2026-11-29` | `court_opinion_or_order` | `1` | `PUBLIC_DOMAIN` | Direct court-stamped Final Judgment signed by Senior U.S. District Judge Sim Lake (`4:24-cv-00622`, Doc. 14, entered May 28, 2024). **Uploadable directly to Admin API.** *ADR-017 note:* Scanned image PDF with ECF header text only — exercises the live Tesseract OCR fallback in `processor-rust`. |
| `sec-press-release-2024-02-22.html` | `text/html` (64 KB) | `0ae949ceb78f863ad29e50bba64b5b8c49dc9012054df600e9d205aee77be8d8` | `https://www.sec.gov/newsroom/press-releases/2024-24` | `2026-11-29` | `gov_primary_record` | `1` | `PUBLIC_DOMAIN` | Official SEC Press Release `2024-24` (Feb. 22, 2024). Saved as `.html` because `sec.gov` does not offer a native PDF version. Before uploading to `POST /api/v1/admin/cases/{id}/evidence` (which accepts PDF/PNG/JPEG/TXT), print to PDF in a browser or export plain text if desired. |
| `sec-litigation-release-2024-05-31.html` | `text/html` (65 KB) | `362a766c4d9a5a40c75a46cc057ce961f35a6b5ffc2e478a9268cb86d433e286` | `https://www.sec.gov/enforcement-litigation/litigation-releases/lr-26013` | `2026-11-29` | `gov_primary_record` | `1` | `PUBLIC_DOMAIN` | Official SEC Litigation Release `LR-26013` (May 31, 2024) summarizing partial & final civil judgments and criminal forfeiture satisfaction. Saved as `.html` (no native PDF on `sec.gov`). |
| `doj-press-release-2024-02-22.html` | `text/html` (108 KB) | `dd5494d33ced99fe4338112327b12e735dabad6dfe0d2b115fe24acffc8ebeeb` | `https://www.justice.gov/usao-sdtx/pr/insider-trading-husband-illegally-profits-17m-after-using-wifes-private-company` | `2026-11-29` | `gov_primary_record` | `1` | `PUBLIC_DOMAIN` | Official DOJ USAO-SDTX plea press release (Feb. 22, 2024). **Capture limitation:** `justice.gov/usao-sdtx/pr/*` returns HTTP 200 with an Akamai Bot Manager JS challenge to automated `curl`; full unmodified HTML was captured from Wayback Machine snapshot `20261019034018` of the canonical DOJ URL so the verbatim text could be audited locally. |
| `doj-press-release-2024-05-21.html` | `text/html` (110 KB) | `77bd51e1cc6b0a38bd141b1e54502c8e9b639538878c3b8f977597407e2b917b` | `https://www.justice.gov/usao-sdtx/pr/houstonian-heads-prison-17m-insider-trading-scheme-using-wifes-private-company` | `2026-11-29` | `gov_primary_record` | `1` | `PUBLIC_DOMAIN` | Official DOJ USAO-SDTX sentencing press release (May 21, 2024). **Capture limitation:** Same Akamai JS bot challenge on `justice.gov` to bare `curl`; full unmodified HTML captured from Wayback Machine snapshot `20261019035852` of the canonical DOJ URL for local audit. Print canonical DOJ URL to PDF from a desktop browser if uploading as PDF to Admin API. |

---

## License Basis

All six documents above are official works authored by officers or employees of the United States federal government (U.S. Department of Justice, U.S. Securities and Exchange Commission, and U.S. District Court for the Southern District of Texas) as part of their official duties and are therefore in the public domain under **17 U.S.C. § 105** (`PUBLIC_DOMAIN`). Zero third-party PACER exhibits are included in this folder (fully compliant with PO Decision Q5).

## Secondary Court Docket Reference URLs (Not Mirrored Locally)

- **Criminal Docket (`4:24-cr-00057`, S.D. Tex.):** `https://www.pacermonitor.com/public/case/52257835/USA_v_Loudon` (accessed `2026-11-29`, HTTP 200)
- **Civil Docket (`4:24-cv-00622`, S.D. Tex.):** `https://www.pacermonitor.com/public/case/52420478/Securities_And_Exchange_Commission_v_Loudon` (accessed `2026-11-29`, HTTP 200)
