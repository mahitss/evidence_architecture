import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type {
  AdminCaseDetail,
  AdminCaseListItem,
  AuditLogEntry,
  CorrectionItem,
} from '../lib/schemas';

export const TEST_CASE_ID = '11111111-1111-4111-8111-111111111111';
export const TEST_CASE_REJECTED_ID = '22222222-2222-4222-8222-222222222222';
export const TEST_CASE_APPROVED_ID = '33333333-3333-4333-8333-333333333333';
export const TEST_EVIDENCE_ID = '44444444-4444-4444-8444-444444444444';
export const TEST_REVIEW_ID = '55555555-5555-4555-8555-555555555555';
export const TEST_REVIEWER_ID = '66666666-6666-4666-8666-666666666666';
export const TEST_CORRECTION_ID = '77777777-7777-4777-8777-777777777777';
export const TEST_AUDIT_ID = '88888888-8888-4888-8888-888888888888';

export const mockCasesList: AdminCaseListItem[] = [
  {
    id: TEST_CASE_ID,
    slug: 'enron-accounting-2001',
    title: 'Enron Accounting Collapse (2001)',
    category: 'financial_crime',
    jurisdiction: 'US',
    eu_origin: false,
    gdpr_verified: false,
    status: 'DRAFT',
    official_briefing: 'Primary federal court records documenting the 2001 collapse.',
    genuine_gaps: ['Certain internal Andersen workpapers were destroyed in 2001.'],
    published_legal_review_id: null,
    search_sync_pending: false,
    published_at: null,
    retracted_at: null,
    retraction_reason: null,
    created_at: '2026-03-01T10:00:00Z',
    updated_at: '2026-03-02T14:30:00Z',
    evidence_count: 1,
  },
  {
    id: TEST_CASE_APPROVED_ID,
    slug: 'worldcom-ledger-2002',
    title: 'WorldCom Capitalized Expense Scheme (2002)',
    category: 'financial_crime',
    jurisdiction: 'US',
    eu_origin: false,
    gdpr_verified: false,
    status: 'APPROVED',
    official_briefing: 'SEC enforcement complaint and bankruptcy examiner report.',
    genuine_gaps: ['Unrecorded verbal directives remain disputed in civil depositions.'],
    published_legal_review_id: TEST_REVIEW_ID,
    search_sync_pending: false,
    published_at: null,
    retracted_at: null,
    retraction_reason: null,
    created_at: '2026-03-03T10:00:00Z',
    updated_at: '2026-03-04T12:00:00Z',
    evidence_count: 1,
  },
];

export const mockDraftCaseDetail: AdminCaseDetail = {
  ...mockCasesList[0]!,
  published_legal_review: null,
  latest_legal_review: null,
  evidence_items: [
    {
      id: TEST_EVIDENCE_ID,
      case_id: TEST_CASE_ID,
      title: 'SEC Civil Complaint (S.D. Tex.)',
      source_type: 'gov_primary_record',
      verification_tier: 1,
      license_status: 'PUBLIC_DOMAIN',
      licensing_record_id: null,
      recreation_source_ids: null,
      recreation_author_note: null,
      source_citation: 'SEC v. Fastow, Civil Action No. H-02-3666 (S.D. Tex. 2002)',
      source_url: 'https://www.sec.gov/litigation/complaints/comp17762.htm',
      issuing_authority: 'U.S. Securities and Exchange Commission',
      license_basis_note: '17 U.S.C. § 105 federal government work',
      mime_type: 'application/pdf',
      byte_size: 48200,
      sha256_hash: 'a'.repeat(64),
      object_key: 'cases/1111/evidence/4444.pdf',
      processing_status: 'COMPLETED',
      prohibited_content_cleared: true,
      is_redacted: false,
      redaction_reason: null,
      retrieved_at: '2026-03-01T10:00:00Z',
      created_at: '2026-03-01T10:00:00Z',
      updated_at: '2026-03-01T10:05:00Z',
      signed_url: 'https://storage.local/signed/4444.pdf',
    },
  ],
  timeline_events: [
    {
      id: 'tl-1',
      date: '2001-12-02',
      title: 'Chapter 11 Bankruptcy Filing',
      description: 'Enron Corp. filed for Chapter 11 protection in S.D.N.Y.',
      order_index: 0,
    },
  ],
};

export const mockRejectedCaseDetail: AdminCaseDetail = {
  ...mockDraftCaseDetail,
  id: TEST_CASE_REJECTED_ID,
  slug: 'rejected-draft-case',
  title: 'Rejected Review Dossier',
  status: 'IN_REVIEW',
  published_legal_review: null,
  latest_legal_review: {
    id: TEST_REVIEW_ID,
    reviewer_id: TEST_REVIEWER_ID,
    external_counsel_ref: 'COUNSEL-2026-REJ-01',
    decision: 'REJECTED',
    prohibited_checklist_passed: false,
    reviewed_at: '2026-03-05T09:00:00Z',
  },
};

export const mockApprovedCaseDetail: AdminCaseDetail = {
  ...mockDraftCaseDetail,
  id: TEST_CASE_APPROVED_ID,
  slug: 'worldcom-ledger-2002',
  title: 'WorldCom Capitalized Expense Scheme (2002)',
  status: 'APPROVED',
  published_legal_review_id: TEST_REVIEW_ID,
  published_legal_review: {
    id: TEST_REVIEW_ID,
    reviewer_id: TEST_REVIEWER_ID,
    external_counsel_ref: 'COUNSEL-2026-APP-09',
    decision: 'APPROVED',
    prohibited_checklist_passed: true,
    reviewed_at: '2026-03-05T10:00:00Z',
  },
  latest_legal_review: {
    id: TEST_REVIEW_ID,
    reviewer_id: TEST_REVIEWER_ID,
    external_counsel_ref: 'COUNSEL-2026-APP-09',
    decision: 'APPROVED',
    prohibited_checklist_passed: true,
    reviewed_at: '2026-03-05T10:00:00Z',
  },
};

export const mockCorrections: CorrectionItem[] = [
  {
    id: TEST_CORRECTION_ID,
    ticket_id: 'COR-2026-0001',
    case_id: TEST_CASE_ID,
    case_slug: 'enron-accounting-2001',
    case_title: 'Enron Accounting Collapse (2001)',
    evidence_id: TEST_EVIDENCE_ID,
    request_type: 'FACTUAL_ERROR',
    requester_contact_email: 'archivist@example.org',
    description: 'Exhibit docket number lists H-02-3665 instead of H-02-3666 on page 2.',
    supporting_citation: 'PACER S.D. Tex. Civil Docket 4:02-cv-03666',
    status: 'OPEN',
    resolution_note: null,
    triaged_by: null,
    triaged_at: null,
    created_at: '2026-03-06T08:15:00Z',
  },
];

export const mockAuditEntries: AuditLogEntry[] = [
  {
    id: TEST_AUDIT_ID,
    actor_id: TEST_REVIEWER_ID,
    action: 'CASE_CREATED',
    entity_type: 'case',
    entity_id: TEST_CASE_ID,
    created_at: '2026-03-01T10:00:00Z',
  },
];

export const defaultHandlers = [
  http.post('/api/v1/admin/login', async ({ request }) => {
    const body = (await request.json()) as { email?: string; password?: string };
    if (body.email === 'admin@casefiles.local' && body.password === 'CorrectPass123!') {
      return HttpResponse.json({
        token: 'jwt-test-token-valid',
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      });
    }
    return HttpResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'invalid credentials' } },
      { status: 401 },
    );
  }),

  http.get('/api/v1/admin/cases', ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const items = status
      ? mockCasesList.filter((c) => c.status === status)
      : mockCasesList;
    return HttpResponse.json({
      items,
      total: items.length,
      limit: 100,
      offset: 0,
    });
  }),

  http.get('/api/v1/admin/cases/:id', ({ params }) => {
    if (params.id === TEST_CASE_REJECTED_ID) {
      return HttpResponse.json(mockRejectedCaseDetail);
    }
    if (params.id === TEST_CASE_APPROVED_ID) {
      return HttpResponse.json(mockApprovedCaseDetail);
    }
    return HttpResponse.json(mockDraftCaseDetail);
  }),

  http.post('/api/v1/admin/cases', async ({ request }) => {
    const body = (await request.json()) as {
      slug: string;
      title: string;
      summary: string;
      category: 'financial_crime' | 'historical_public_record';
      jurisdiction?: string;
    };
    if (body.slug === 'taken-slug') {
      return HttpResponse.json(
        { error: { code: 'CONFLICT', message: 'case slug already exists' } },
        { status: 409 },
      );
    }
    return HttpResponse.json(
      {
        ...mockCasesList[0],
        id: '99999999-9999-4999-8999-999999999999',
        slug: body.slug,
        title: body.title,
        category: body.category,
        jurisdiction: body.jurisdiction ?? 'US',
        official_briefing: body.summary,
        status: 'DRAFT',
      },
      { status: 201 },
    );
  }),

  http.put('/api/v1/admin/cases/:id', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      ...mockCasesList[0],
      ...body,
    });
  }),

  http.post('/api/v1/admin/cases/:id/evidence', () => {
    return HttpResponse.json(
      {
        evidence_id: 'aaaa1111-1111-4111-8111-111111111111',
        processing_status: 'PENDING',
        job_published: true,
        sha256_hash: 'b'.repeat(64),
        storage_key: 'cases/1111/evidence/aaaa.pdf',
      },
      { status: 202 },
    );
  }),

  http.put('/api/v1/admin/evidence/:id', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      evidence: {
        ...mockDraftCaseDetail.evidence_items[0],
        ...body,
      },
      re_review_triggered: false,
      parent_case_status: 'DRAFT',
    });
  }),

  http.post('/api/v1/admin/cases/:id/legal-review', async ({ request, params }) => {
    const body = (await request.json()) as {
      decision: string;
      external_counsel_ref: string;
      prohibited_checklist_passed: boolean;
      genuine_gaps_verified: boolean;
      license_audit_passed: boolean;
      notes: string;
    };
    return HttpResponse.json(
      {
        id: TEST_REVIEW_ID,
        case_id: String(params.id),
        reviewer_id: TEST_REVIEWER_ID,
        external_counsel_ref: body.external_counsel_ref,
        decision: body.decision,
        prohibited_checklist_passed: body.prohibited_checklist_passed,
        genuine_gaps_verified: body.genuine_gaps_verified,
        license_audit_passed: body.license_audit_passed,
        notes: body.notes,
        reviewed_at: '2026-03-06T12:00:00Z',
        created_at: '2026-03-06T12:00:00Z',
      },
      { status: 201 },
    );
  }),

  http.post('/api/v1/admin/cases/:id/publish', () => {
    return HttpResponse.json({
      ...mockApprovedCaseDetail,
      status: 'PUBLISHED',
      published_at: '2026-03-06T12:05:00Z',
    });
  }),

  http.post('/api/v1/admin/cases/:id/retract', async ({ request }) => {
    const body = (await request.json()) as { reason: string };
    return HttpResponse.json({
      ...mockApprovedCaseDetail,
      status: 'RETRACTED',
      retracted_at: '2026-03-06T12:10:00Z',
      retraction_reason: body.reason,
    });
  }),

  http.get('/api/v1/admin/corrections', ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const items = status
      ? mockCorrections.filter((c) => {
          if (status === 'RESOLVED') {
            return c.status === 'RESOLVED' || c.status === 'RESOLVED_UPDATED' || c.status === 'RESOLVED_NO_CHANGE';
          }
          if (status === 'DISMISSED') {
            return c.status === 'DISMISSED' || c.status === 'SPAM_DISMISSED';
          }
          return c.status === status;
        })
      : mockCorrections;
    return HttpResponse.json({
      items,
      total: items.length,
      limit: 100,
      offset: 0,
    });
  }),

  http.put('/api/v1/admin/corrections/:id', async ({ request, params }) => {
    const body = (await request.json()) as { status: 'RESOLVED' | 'DISMISSED'; notes: string };
    return HttpResponse.json({
      ...mockCorrections[0],
      id: String(params.id),
      status: body.status === 'RESOLVED' ? 'RESOLVED_UPDATED' : 'SPAM_DISMISSED',
      resolution_note: body.notes,
      triaged_by: TEST_REVIEWER_ID,
      triaged_at: '2026-03-06T13:00:00Z',
    });
  }),

  http.get('/api/v1/admin/audit', () => {
    return HttpResponse.json({
      items: mockAuditEntries,
      total: mockAuditEntries.length,
    });
  }),
];

export const server = setupServer(...defaultHandlers);
