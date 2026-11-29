/**
 * Same-origin proxy for Lighthouse CI against mobile-web preview (http://localhost:4173).
 * Serves static seed case JSON (matching 000002_seed_dev.up.sql) on GET /api/v1/cases*
 * so Lighthouse audits both / and /case/test-case-001 with real rendered content and zero network errors.
 */
import http from 'node:http';

const PREVIEW_HOST = '127.0.0.1';
const PREVIEW_PORT = Number(process.env.LH_PREVIEW_PORT ?? '4183');
const LISTEN_PORT = Number(process.env.LH_LISTEN_PORT ?? '4173');

const SEED_CASE = {
  id: '10000000-0000-0000-0000-000000000001',
  slug: 'test-case-001',
  title: 'Test Case — Placeholder',
  summary: 'Placeholder Official Briefing grounded strictly in Tier 1 federal docket filings for local schema verification.',
  official_briefing: 'Placeholder Official Briefing grounded strictly in Tier 1 federal docket filings for local schema verification.',
  category: 'financial_crime',
  jurisdiction: 'US-FEDERAL',
  status: 'PUBLISHED',
  published_at: '2026-03-01T10:00:00Z',
  evidence_count: 3,
  genuine_gaps: [
    {
      claim: 'Exact clearing timestamp of offshore wire transfer #2',
      why_unverified: 'Corresponding bank attachment remains under federal protective order in test docket 00-cr-0001.',
      highest_available_tier: 'Tier 3',
      citation_url: null,
    },
  ],
  evidence_items: [
    {
      id: '40000000-0000-0000-0000-000000000001',
      title: 'Federal Criminal Indictment (Placeholder)',
      type: 'gov_primary_record',
      source_type: 'gov_primary_record',
      verification_tier: 1,
      license_status: 'PUBLIC_DOMAIN',
      source_citation: 'U.S. v. Placeholder, S.D.N.Y. Docket 24-cr-00001, ECF No. 1',
      source_url: 'https://www.justice.gov/example-placeholder-indictment',
      issuing_authority: 'U.S. District Court S.D.N.Y.',
      license_basis_note: '17 U.S.C. § 105 federal government officer work',
      mime_type: 'application/pdf',
      sha256_hash: 'a'.repeat(64),
      retrieved_at: '2026-03-01T10:00:00Z',
    },
  ],
  timeline_events: [
    {
      id: '50000000-0000-0000-0000-000000000001',
      event_start_date: '2023-03-15',
      event_end_date: null,
      sort_order: 1,
      event_type: 'transaction',
      title: 'Alleged Wire Transfer to Offshore Entity',
      summary: 'Indictment alleges transfer of funds across shell intermediaries prior to regulatory inquiry.',
      verification_tier: 1,
      linked_evidence_ids: ['40000000-0000-0000-0000-000000000001'],
      has_conflict: false,
    },
  ],
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url ?? '/', `http://localhost:${LISTEN_PORT}`);

  if (reqUrl.pathname === '/api/v1/cases' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' });
    res.end(JSON.stringify({ data: [SEED_CASE], next_cursor: null, has_more: false }));
    return;
  }

  if (reqUrl.pathname === '/api/v1/cases/test-case-001' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' });
    res.end(JSON.stringify(SEED_CASE));
    return;
  }

  const proxyReq = http.request(
    {
      hostname: PREVIEW_HOST,
      port: PREVIEW_PORT,
      path: req.url ?? '/',
      method: req.method,
      headers: {
        ...req.headers,
        host: `${PREVIEW_HOST}:${PREVIEW_PORT}`,
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
    }
    res.end(err.message);
  });

  req.pipe(proxyReq, { end: true });
});

server.listen(LISTEN_PORT, '127.0.0.1', () => {
  console.log(`[lighthouse-proxy] listening on http://localhost:${LISTEN_PORT} -> preview:${PREVIEW_PORT}`);
});
