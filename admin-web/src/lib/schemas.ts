import { z } from 'zod';

export const CASE_CATEGORIES = ['financial_crime', 'historical_public_record'] as const;
export type CaseCategory = (typeof CASE_CATEGORIES)[number];

export const CASE_STATUSES = [
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'RETRACTED',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const SOURCE_TYPES = [
  'gov_primary_record',
  'court_opinion_or_order',
  'third_party_exhibit',
  'historical_public_domain',
  'licensed_media',
  'in_house_recreation',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const LICENSE_STATUSES = ['PUBLIC_DOMAIN', 'LICENSED', 'RECREATED'] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

export const PROCESSING_STATUSES = ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'] as const;
export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number];

export const LEGAL_DECISIONS = ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'] as const;
export type LegalDecision = (typeof LEGAL_DECISIONS)[number];

export const CORRECTION_STATUSES = [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED',
  'RESOLVED_UPDATED',
  'RESOLVED_NO_CHANGE',
  'DISMISSED',
  'SPAM_DISMISSED',
] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

export const ApiErrorBodySchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        request_id: z.string().optional(),
      })
      .optional(),
    code: z.string().optional(),
    message: z.string().optional(),
  })
  .passthrough();

export const LoginResponseSchema = z.object({
  token: z.string().min(1),
  expires_at: z.string().min(1),
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const LegalReviewSummarySchema = z.object({
  id: z.string().uuid(),
  reviewer_id: z.string().uuid(),
  external_counsel_ref: z.string(),
  decision: z.string(),
  prohibited_checklist_passed: z.boolean(),
  reviewed_at: z.string(),
});
export type LegalReviewSummary = z.infer<typeof LegalReviewSummarySchema>;

export const LegalReviewSchema = z.object({
  id: z.string().uuid(),
  case_id: z.string().uuid(),
  reviewer_id: z.string().uuid(),
  external_counsel_ref: z.string(),
  decision: z.string(),
  prohibited_checklist_passed: z.boolean(),
  genuine_gaps_verified: z.boolean(),
  license_audit_passed: z.boolean(),
  notes: z.string(),
  reviewed_at: z.string(),
  created_at: z.string(),
});
export type LegalReview = z.infer<typeof LegalReviewSchema>;

export const TimelineEventSchema = z.object({
  id: z.string(),
  date: z.string(),
  title: z.string(),
  description: z.string().default(''),
  order_index: z.number().int().nonnegative().optional(),
});
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const EvidenceMetadataSchema = z.object({
  id: z.string().uuid(),
  case_id: z.string().uuid(),
  title: z.string(),
  source_type: z.enum(SOURCE_TYPES),
  verification_tier: z.number().int().min(1).max(4),
  license_status: z.enum(LICENSE_STATUSES),
  licensing_record_id: z.string().uuid().nullable().optional(),
  recreation_source_ids: z.array(z.string()).nullable().optional(),
  recreation_author_note: z.string().nullable().optional(),
  source_citation: z.string().default(''),
  source_url: z.string().nullable().optional(),
  issuing_authority: z.string().default(''),
  license_basis_note: z.string().default(''),
  mime_type: z.string().default('application/pdf'),
  byte_size: z.number().int().nonnegative().default(0),
  sha256_hash: z.string().default(''),
  object_key: z.string().default(''),
  processing_status: z.enum(PROCESSING_STATUSES),
  prohibited_content_cleared: z.boolean().default(false),
  is_redacted: z.boolean().default(false),
  redaction_reason: z.string().nullable().optional(),
  retrieved_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  signed_url: z.string().default(''),
});
export type EvidenceMetadata = z.infer<typeof EvidenceMetadataSchema>;

export const CaseCoreSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  category: z.enum(CASE_CATEGORIES),
  jurisdiction: z.string().default('US'),
  eu_origin: z.boolean().default(false),
  gdpr_verified: z.boolean().default(false),
  status: z.enum(CASE_STATUSES),
  official_briefing: z.string().default(''),
  genuine_gaps: z.union([z.array(z.unknown()), z.string(), z.null()]).optional(),
  published_corrections_log: z.union([z.array(z.unknown()), z.null()]).optional(),
  published_legal_review_id: z.string().uuid().nullable().optional(),
  search_sync_pending: z.boolean().default(false),
  published_at: z.string().nullable().optional(),
  retracted_at: z.string().nullable().optional(),
  retraction_reason: z.string().nullable().optional(),
  created_by: z.string().uuid().optional(),
  updated_by: z.string().uuid().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type CaseCore = z.infer<typeof CaseCoreSchema>;

export const AdminCaseListItemSchema = CaseCoreSchema.extend({
  evidence_count: z.number().int().nonnegative().default(0),
});
export type AdminCaseListItem = z.infer<typeof AdminCaseListItemSchema>;

export const AdminCaseListResponseSchema = z.object({
  items: z.array(AdminCaseListItemSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional(),
});
export type AdminCaseListResponse = z.infer<typeof AdminCaseListResponseSchema>;

export const AdminCaseDetailSchema = CaseCoreSchema.extend({
  published_legal_review: LegalReviewSummarySchema.nullable().optional(),
  latest_legal_review: LegalReviewSummarySchema.nullable().optional(),
  evidence_items: z.array(EvidenceMetadataSchema).default([]),
  timeline_events: z.array(TimelineEventSchema).default([]),
});
export type AdminCaseDetail = z.infer<typeof AdminCaseDetailSchema>;

export const UploadEvidenceResponseSchema = z.object({
  evidence_id: z.string().uuid(),
  processing_status: z.enum(PROCESSING_STATUSES),
  job_published: z.boolean(),
  sha256_hash: z.string(),
  storage_key: z.string(),
});
export type UploadEvidenceResponse = z.infer<typeof UploadEvidenceResponseSchema>;

export const UpdateEvidenceResponseSchema = z.object({
  evidence: EvidenceMetadataSchema,
  re_review_triggered: z.boolean(),
  parent_case_status: z.enum(CASE_STATUSES),
});
export type UpdateEvidenceResponse = z.infer<typeof UpdateEvidenceResponseSchema>;

export const CorrectionItemSchema = z.object({
  id: z.string().uuid(),
  ticket_id: z.string(),
  case_id: z.string().uuid(),
  case_slug: z.string().default(''),
  case_title: z.string().default(''),
  evidence_id: z.string().uuid().nullable().optional(),
  request_type: z.string(),
  requester_contact_email: z.string().nullable().optional(),
  description: z.string(),
  supporting_citation: z.string().nullable().optional(),
  status: z.enum(CORRECTION_STATUSES),
  resolution_note: z.string().nullable().optional(),
  triaged_by: z.string().uuid().nullable().optional(),
  triaged_at: z.string().nullable().optional(),
  created_at: z.string(),
});
export type CorrectionItem = z.infer<typeof CorrectionItemSchema>;

export const AdminCorrectionsListResponseSchema = z.object({
  items: z.array(CorrectionItemSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional(),
});
export type AdminCorrectionsListResponse = z.infer<typeof AdminCorrectionsListResponseSchema>;

export const AuditLogEntrySchema = z.object({
  id: z.string().uuid(),
  actor_id: z.string().uuid().nullable().optional(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: z.string().uuid().nullable().optional(),
  created_at: z.string(),
});
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;

export const AdminAuditListResponseSchema = z.object({
  items: z.array(AuditLogEntrySchema),
  total: z.number().int().nonnegative().optional(),
});
export type AdminAuditListResponse = z.infer<typeof AdminAuditListResponseSchema>;

export function extractGenuineGapsNote(raw: CaseCore['genuine_gaps']): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    const parts: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string' && item.trim().length > 0) {
        parts.push(item.trim());
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const summary =
          typeof rec.description === 'string'
            ? rec.description
            : typeof rec.note === 'string'
              ? rec.note
              : typeof rec.title === 'string'
                ? rec.title
                : '';
        if (summary.trim().length > 0) {
          parts.push(summary.trim());
        }
      }
    }
    return parts.join('\n');
  }
  return '';
}

export function serializeGenuineGapsNote(note: string): string[] {
  const lines = note
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines;
}
