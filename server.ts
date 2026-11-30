import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const MOBILE_DIST = path.join(__dirname, 'mobile-web', 'dist');
const EVIDENCE_DIR = path.join(__dirname, 'docs', '03-research', 'case-001-tyler-loudon-evidence');

interface PreviewEvidence {
  id: string;
  case_id: string;
  title: string;
  description: string;
  type: string;
  source_type: string;
  verification_tier: number;
  license_status: string;
  license_basis_note: string;
  source_citation: string;
  issuing_authority: string;
  source_url: string;
  local_file: string | null;
  mime_type: string;
  byte_size: number;
  page_count: number | null;
  ocr_used: boolean;
  sha256_hash: string;
  is_redacted: boolean;
  redaction_reason: string | null;
  warning_level: string;
  retrieved_at: string;
}

const CASE_001_ID = '01937690-0001-7000-8000-000000000001';

const EVIDENCE_ITEMS: PreviewEvidence[] = [
  {
    id: '01937690-e001-7000-8000-000000000001',
    case_id: CASE_001_ID,
    title: 'SEC Civil Complaint — SEC v. Tyler Loudon (Doc. 1)',
    description:
      'Official federal civil enforcement complaint filed Feb. 22, 2024 in U.S. District Court for the Southern District of Texas (No. 4:24-cv-00622) detailing insider trading in TravelCenters of America ahead of the BP acquisition.',
    type: 'document',
    source_type: 'gov_primary_record',
    verification_tier: 1,
    license_status: 'PUBLIC_DOMAIN',
    license_basis_note: 'Work of the U.S. Federal Government (17 U.S.C. § 105).',
    source_citation: 'SEC v. Tyler Loudon, No. 4:24-cv-00622, Doc. 1 (S.D. Tex. Feb. 22, 2024)',
    issuing_authority: 'U.S. Securities and Exchange Commission',
    source_url: 'https://www.sec.gov/files/litigation/complaints/2024/comp-pr2024-24.pdf',
    local_file: 'complaint-2024-02-22.pdf',
    mime_type: 'application/pdf',
    byte_size: 478588,
    page_count: 7,
    ocr_used: false,
    sha256_hash: 'aad0bcd3b01ce6f5f9d0e97b42dca1eeb9b4d84d447ac779de812100a8a33766',
    is_redacted: false,
    redaction_reason: null,
    warning_level: 'NONE',
    retrieved_at: '2026-11-29T00:00:00Z',
  },
  {
    id: '01937690-e002-7000-8000-000000000002',
    case_id: CASE_001_ID,
    title: 'Signed Final Judgment — SEC v. Tyler Loudon (Doc. 14)',
    description:
      'Court-stamped Final Judgment signed by Senior U.S. District Judge Sim Lake on May 28, 2024 ordering permanent injunction, officer-and-director bar, and $1,845,600.06 disgorgement/interest deemed satisfied by $1,763,522 criminal forfeiture.',
    type: 'document',
    source_type: 'court_opinion_or_order',
    verification_tier: 1,
    license_status: 'PUBLIC_DOMAIN',
    license_basis_note: 'Federal judicial order in the public domain (17 U.S.C. § 105).',
    source_citation: 'SEC v. Tyler Loudon, No. 4:24-cv-00622, Doc. 14 (S.D. Tex. May 28, 2024)',
    issuing_authority: 'U.S. District Court, Southern District of Texas',
    source_url: 'https://www.sec.gov/files/judg24-cv-00622loudon.pdf',
    local_file: 'final-judgment-2024-05-28.pdf',
    mime_type: 'application/pdf',
    byte_size: 50791,
    page_count: 3,
    ocr_used: true,
    sha256_hash: '49cc4d3730b9e677d257e883f15253a86034172a7347eab8a417a9d7524731ec',
    is_redacted: false,
    redaction_reason: null,
    warning_level: 'NONE',
    retrieved_at: '2026-11-29T00:00:00Z',
  },
  {
    id: '01937690-e003-7000-8000-000000000003',
    case_id: CASE_001_ID,
    title: 'DOJ Sentencing Press Release (USAO-SDTX, May 21, 2024)',
    description:
      'U.S. Attorney’s Office for the Southern District of Texas announcement that Tyler Loudon was sentenced to 24 months in federal prison followed by one year of supervised release after forfeiting illicit insider-trading profits.',
    type: 'document',
    source_type: 'gov_primary_record',
    verification_tier: 1,
    license_status: 'PUBLIC_DOMAIN',
    license_basis_note: 'Work of the U.S. Federal Government (17 U.S.C. § 105).',
    source_citation: 'DOJ USAO-SDTX Press Release (May 21, 2024) — U.S. v. Tyler Loudon, 4:24-cr-00057',
    issuing_authority: 'U.S. Department of Justice (USAO-SDTX)',
    source_url:
      'https://www.justice.gov/usao-sdtx/pr/houstonian-heads-prison-17m-insider-trading-scheme-using-wifes-private-company',
    local_file: 'doj-press-release-2024-05-21.html',
    mime_type: 'text/html',
    byte_size: 111844,
    page_count: null,
    ocr_used: false,
    sha256_hash: '77bd51e1cc6b0a38bd141b1e54502c8e9b639538878c3b8f977597407e2b917b',
    is_redacted: false,
    redaction_reason: null,
    warning_level: 'NONE',
    retrieved_at: '2026-11-29T00:00:00Z',
  },
  {
    id: '01937690-e004-7000-8000-000000000004',
    case_id: CASE_001_ID,
    title: 'SEC Press Release 2024-24 & Litigation Release LR-26013',
    description:
      'Official SEC press release announcing civil insider-trading charges on Feb. 22, 2024 and Litigation Release LR-26013 (May 31, 2024) confirming Final Judgment by consent with appeal waiver.',
    type: 'document',
    source_type: 'gov_primary_record',
    verification_tier: 1,
    license_status: 'PUBLIC_DOMAIN',
    license_basis_note: 'Work of the U.S. Federal Government (17 U.S.C. § 105).',
    source_citation: 'SEC Press Release 2024-24 (Feb. 22, 2024) & LR-26013 (May 31, 2024)',
    issuing_authority: 'U.S. Securities and Exchange Commission',
    source_url: 'https://www.sec.gov/enforcement-litigation/litigation-releases/lr-26013',
    local_file: 'sec-litigation-release-2024-05-31.html',
    mime_type: 'text/html',
    byte_size: 66190,
    page_count: null,
    ocr_used: false,
    sha256_hash: '362a766c4d9a5a40c75a46cc057ce961f35a6b5ffc2e478a9268cb86d433e286',
    is_redacted: false,
    redaction_reason: null,
    warning_level: 'NONE',
    retrieved_at: '2026-11-29T00:00:00Z',
  },
];

const TIMELINE_EVENTS = [
  {
    id: '01937690-t001-7000-8000-000000000001',
    case_id: CASE_001_ID,
    event_start_date: '2022-04-01',
    event_end_date: null,
    sort_order: 1,
    event_type: 'other',
    title: 'BP and TravelCenters of America Execute Confidentiality Agreement',
    summary:
      'BP p.l.c. and TravelCenters of America Inc. executed a confidentiality agreement regarding a potential strategic acquisition; Loudon’s then-wife, a BP M&A manager, was assigned to the transaction team.',
    verification_tier: 1,
    has_conflict: false,
    controlling_status_note: null,
  },
  {
    id: '01937690-t002-7000-8000-000000000002',
    case_id: CASE_001_ID,
    event_start_date: '2022-12-27',
    event_end_date: '2023-02-15',
    sort_order: 2,
    event_type: 'transaction',
    title: 'Loudon Accumulates 46,450 Shares of TravelCenters of America Stock',
    summary:
      'Without his wife’s knowledge, after overhearing remote work conversations at home and during a trip to Rome, Loudon liquidated holdings across his brokerage account and Roth IRA to buy 46,450 shares of TA.',
    verification_tier: 1,
    has_conflict: true,
    controlling_status_note:
      'Court-filed SEC Complaint ¶ 11 (Dec. 27, 2022 / 46,450 shares) controls over SEC LR-26013 summary rounding (Dec. 22, 2022 / ~46,000 shares).',
  },
  {
    id: '01937690-t003-7000-8000-000000000003',
    case_id: CASE_001_ID,
    event_start_date: '2023-02-16',
    event_end_date: null,
    sort_order: 3,
    event_type: 'transaction',
    title: 'Acquisition Announced; Loudon Sells All 46,450 Shares for ~$1.76M Profit',
    summary:
      'BP and TA publicly announced an $86/share cash acquisition. TA rose 70.8% from $49.94 to $84.43, and Loudon immediately sold all 46,450 shares for approximately $1.76 million in realized profits.',
    verification_tier: 1,
    has_conflict: false,
    controlling_status_note: null,
  },
  {
    id: '01937690-t004-7000-8000-000000000004',
    case_id: CASE_001_ID,
    event_start_date: '2023-04-03',
    event_end_date: null,
    sort_order: 4,
    event_type: 'other',
    title: 'Confession Following FINRA Inquiry; Spouse Cleared by BP Review',
    summary:
      'Following a late-March FINRA deal-chronology inquiry, Loudon confessed the trades to his wife. She reported it to BP; BP reviewed her emails and texts, found no evidence she knowingly leaked the deal, and terminated her employment.',
    verification_tier: 1,
    has_conflict: false,
    controlling_status_note: null,
  },
  {
    id: '01937690-t005-7000-8000-000000000005',
    case_id: CASE_001_ID,
    event_start_date: '2024-02-22',
    event_end_date: null,
    sort_order: 5,
    event_type: 'filing',
    title: 'Criminal Guilty Plea, Forfeiture Order & Parallel SEC Civil Complaint',
    summary:
      'Loudon pleaded guilty to federal securities fraud in U.S. v. Tyler Loudon (4:24-cr-00057, S.D. Tex.) and agreed to forfeit $1,763,522. The SEC simultaneously filed SEC v. Tyler Loudon (4:24-cv-00622).',
    verification_tier: 1,
    has_conflict: false,
    controlling_status_note: null,
  },
  {
    id: '01937690-t006-7000-8000-000000000006',
    case_id: CASE_001_ID,
    event_start_date: '2024-05-21',
    event_end_date: null,
    sort_order: 6,
    event_type: 'verdict',
    title: 'Sentenced to 24 Months in Federal Prison',
    summary:
      'Senior U.S. District Judge Sim Lake sentenced Loudon to 24 months in federal prison plus one year of supervised release, noting prior forfeiture of $1,763,522 in illicit proceeds.',
    verification_tier: 1,
    has_conflict: false,
    controlling_status_note: 'Final criminal disposition (U.S. v. Tyler Loudon, S.D. Tex.).',
  },
  {
    id: '01937690-t007-7000-8000-000000000007',
    case_id: CASE_001_ID,
    event_start_date: '2024-05-28',
    event_end_date: null,
    sort_order: 7,
    event_type: 'verdict',
    title: 'Final Civil Judgment Entered by Consent (Appeal Waived)',
    summary:
      'Judge Sim Lake entered Final Judgment imposing a permanent antifraud injunction, permanent officer-and-director bar, and $1,845,600.06 disgorgement/prejudgment interest deemed satisfied by criminal forfeiture.',
    verification_tier: 1,
    has_conflict: false,
    controlling_status_note: 'Case closed; explicit waiver of appeal.',
  },
];

const CASE_001 = {
  id: CASE_001_ID,
  slug: 'tyler-loudon',
  title: 'United States v. Tyler Loudon (Insider Trading — TravelCenters of America)',
  summary:
    'Federal criminal and SEC civil insider-trading prosecution in the Southern District of Texas (2024) arising from $1.76 million in illicit profits on TravelCenters of America stock ahead of BP’s February 2023 acquisition announcement. Preview draft pending external legal review.',
  official_briefing:
    'Between December 27, 2022 and February 16, 2023, Houston resident Tyler Loudon purchased 46,450 shares of TravelCenters of America Inc. ("TA") after overhearing confidential merger discussions conducted by his then-wife, a BP mergers and acquisitions manager working remotely. When BP announced its $86/share acquisition of TA on February 16, 2023, Loudon sold all shares for approximately $1.76 million in realized profits. BP reviewed his wife’s emails and texts and found no evidence she knowingly leaked the deal or knew of the trades. On February 22, 2024, Loudon pleaded guilty to securities fraud (No. 4:24-cr-00057, S.D. Tex.) and consented to parallel SEC enforcement charges (No. 4:24-cv-00622). On May 21, 2024, Senior U.S. District Judge Sim Lake sentenced Loudon to 24 months in federal prison, one year of supervised release, and forfeiture of $1,763,522; Final Civil Judgment with permanent injunction and officer-and-director bar entered May 28, 2024.',
  category: 'financial_crime',
  jurisdiction: 'US-Federal (S.D. Tex.)',
  published_at: '2026-11-29T00:00:00Z',
  updated_at: '2026-11-29T00:00:00Z',
  evidence_count: EVIDENCE_ITEMS.length,
  genuine_gaps: [
    {
      claim: 'Whether a separate criminal monetary fine or mandatory $100 special assessment was imposed in addition to the 24-month sentence and $1,763,522 forfeiture.',
      why_unverified:
        'Neither the DOJ USAO-SDTX May 21, 2024 press release nor the signed SEC Final Judgment mentions a criminal fine; the signed criminal Judgment in 4:24-cr-00057 is behind the PACER paywall.',
    },
    {
      claim: 'Exact statutory citation and count wording of the criminal Information and Plea Agreement in 4:24-cr-00057.',
      why_unverified:
        'The criminal Information and Plea Agreement are not hosted as direct free PDFs on justice.gov and require PACER retrieval.',
    },
    {
      claim: 'Verbatim sentencing-hearing remarks by Judge Sim Lake and defense counsel on May 21, 2024.',
      why_unverified:
        'No federal court sentencing hearing transcript is publicly archived; only the DOJ press release summary is publicly available.',
    },
    {
      claim: 'Exact Bureau of Prisons self-surrender date, assigned facility, and current incarceration or release status.',
      why_unverified:
        'DOJ press release stated facility was to be determined; live BOP Inmate Locator records were not archived in this Tier 1 package.',
    },
  ],
  genuine_gaps_note:
    'All four items above reflect primary records behind PACER or not publicly released as downloadable Tier 1 filings.',
  evidence_items: EVIDENCE_ITEMS.map(({ local_file: _lf, ...rest }) => rest),
  timeline: TIMELINE_EVENTS,
  timeline_events: TIMELINE_EVENTS,
};

const CASES = [CASE_001];

const app = express();
app.use(express.json({ limit: '64kb' }));

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', mode: 'ai-studio-preview', cases_loaded: CASES.length });
});

// Stream real downloaded Case 001 evidence PDFs / HTML files
app.get('/preview-files/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(EVIDENCE_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Evidence file not found.' } });
    return;
  }
  if (safeName.endsWith('.pdf')) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  } else if (safeName.endsWith('.html')) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
  }
  res.sendFile(fullPath);
});

// Reader API: list cases
app.get('/api/v1/cases', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const filtered = category ? CASES.filter((c) => c.category === category) : CASES;
  res.json({
    data: filtered.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      summary: c.summary,
      category: c.category,
      jurisdiction: c.jurisdiction,
      published_at: c.published_at,
      updated_at: c.updated_at,
      evidence_count: c.evidence_count,
    })),
    next_cursor: null,
    has_more: false,
  });
});

// Reader API: case detail by slug
app.get('/api/v1/cases/:slug', (req, res) => {
  const found = CASES.find((c) => c.slug === req.params.slug);
  if (!found) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Case not found.' } });
    return;
  }
  res.json({ data: found });
});

// Reader API: evidence detail by id
app.get('/api/v1/evidence/:id', (req, res) => {
  const ev = EVIDENCE_ITEMS.find((e) => e.id === req.params.id);
  if (!ev) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Evidence item not found.' } });
    return;
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.trim().length > 0
      ? forwardedProto.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('host') ?? `localhost:${PORT}`;
  const fileUrl = ev.local_file
    ? `${proto}://${host}/preview-files/${encodeURIComponent(ev.local_file)}`
    : null;
  res.json({
    data: {
      id: ev.id,
      case_id: ev.case_id,
      title: ev.title,
      description: ev.description,
      type: ev.type,
      source_type: ev.source_type,
      verification_tier: ev.verification_tier,
      license_status: ev.license_status,
      license_basis_note: ev.license_basis_note,
      source_citation: ev.source_citation,
      issuing_authority: ev.issuing_authority,
      source_url: ev.source_url,
      storage_url: fileUrl,
      signed_file_url: fileUrl,
      signed_url_expires_at: new Date(Date.now() + 300_000).toISOString(),
      recreation_author_note: null,
      mime_type: ev.mime_type,
      byte_size: ev.byte_size,
      page_count: ev.page_count,
      ocr_used: ev.ocr_used,
      sha256_hash: ev.sha256_hash,
      is_redacted: ev.is_redacted,
      redaction_reason: ev.redaction_reason,
      warning_level: ev.warning_level,
      retrieved_at: ev.retrieved_at,
    },
  });
});

// Reader API: search
app.get('/api/v1/search', (req, res) => {
  const q = (typeof req.query.q === 'string' ? req.query.q : '').trim().toLowerCase();
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const hits = CASES.filter((c) => {
    if (category && c.category !== category) return false;
    if (!q) return true;
    const haystack = `${c.title} ${c.summary} ${c.official_briefing} ${c.jurisdiction}`.toLowerCase();
    return haystack.includes(q);
  }).map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    category: c.category,
    published_at: c.published_at,
    evidence_count: c.evidence_count,
    highlight: c.summary,
  }));
  res.json({ data: hits, next_cursor: null, has_more: false });
});

// Reader API: submit correction (anonymous preview handler)
app.post('/api/v1/corrections', (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const id = crypto.randomUUID();
  const ticket = `COR-${id.slice(0, 8).toUpperCase()}`;
  const isHoneypot = typeof body.honeypot_field === 'string' && body.honeypot_field.trim().length > 0;
  res.status(isHoneypot ? 202 : 201).json({
    data: {
      correction_id: id,
      ticket_id: ticket,
      status: 'OPEN',
      created_at: new Date().toISOString(),
    },
  });
});

// Serve mobile-web static PWA bundle
if (fs.existsSync(MOBILE_DIST)) {
  app.use(express.static(MOBILE_DIST));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(MOBILE_DIST, 'index.html'));
  });
} else {
  app.get('*', (_req, res) => {
    res.status(503).send('mobile-web/dist not built yet. Run: VITE_API_URL="/" npm --prefix mobile-web run build');
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Case Files Reader Preview running at http://0.0.0.0:${PORT} (serving mobile-web/dist + Case 001 preview API)`);
});
