import type { LicenseStatus, SourceType } from '../../lib/schemas';

export const Q5_VIOLATION_MESSAGE =
  'Third-party exhibits cannot be PUBLIC_DOMAIN. Use LICENSED or cite via a Tier 1 court opinion.';
export const RECREATED_TIER_MESSAGE = 'Recreations cannot claim Tier 3+.';
export const LICENSING_RECORD_REQUIRED_MESSAGE =
  'LICENSED evidence requires a valid UUID licensing_record_id.';
export const RECREATION_FIELDS_REQUIRED_MESSAGE =
  'RECREATED evidence requires both recreation_source_ids and recreation_author_note.';
export const PUBLIC_DOMAIN_SOURCE_URL_MESSAGE =
  'PUBLIC_DOMAIN evidence requires a source URL (http:// or https://).';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type EvidencePolicyErrorCode =
  | 'Q5_VIOLATION'
  | 'RECREATED_TIER_TOO_HIGH'
  | 'LICENSING_RECORD_REQUIRED'
  | 'RECREATION_FIELDS_REQUIRED'
  | 'SOURCE_URL_REQUIRED';

export interface EvidencePolicyViolation {
  code: EvidencePolicyErrorCode;
  field:
    | 'license_status'
    | 'verification_tier'
    | 'licensing_record_id'
    | 'recreation_source_ids'
    | 'source_url';
  message: string;
}

export interface EvidencePolicyInput {
  source_type: SourceType;
  license_status: LicenseStatus;
  verification_tier: number;
  source_url?: string;
  licensing_record_id?: string;
  recreation_source_ids?: string[] | string;
  recreation_author_note?: string;
  requirePublicDomainUrl?: boolean;
}

export function parseRecreationSourceIds(raw: string[] | string | undefined): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => item.trim()).filter((item) => item.length > 0);
  }
  return raw
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * Pure client-side mirror of backend-go/internal/handlers/admin_evidence_write.go
 * validateEvidenceIntegrityPolicy(). Blocks prohibited evidence combinations BEFORE
 * hitting the API so reviewers receive immediate, actionable feedback.
 */
export function validateEvidencePolicy(
  input: EvidencePolicyInput,
): EvidencePolicyViolation[] {
  const violations: EvidencePolicyViolation[] = [];

  // Rule 1 (Q5): third_party_exhibit can NEVER be PUBLIC_DOMAIN.
  if (input.source_type === 'third_party_exhibit' && input.license_status === 'PUBLIC_DOMAIN') {
    violations.push({
      code: 'Q5_VIOLATION',
      field: 'license_status',
      message: Q5_VIOLATION_MESSAGE,
    });
  }

  // Rule 2 (4x3 Matrix R1): RECREATED evidence cannot claim Tier 3 or Tier 4.
  if (input.license_status === 'RECREATED' && input.verification_tier >= 3) {
    violations.push({
      code: 'RECREATED_TIER_TOO_HIGH',
      field: 'verification_tier',
      message: RECREATED_TIER_MESSAGE,
    });
  }

  // Rule 3: LICENSED requires a valid UUID licensing_record_id.
  if (input.license_status === 'LICENSED') {
    const recId = (input.licensing_record_id ?? '').trim();
    if (!recId || !UUID_REGEX.test(recId)) {
      violations.push({
        code: 'LICENSING_RECORD_REQUIRED',
        field: 'licensing_record_id',
        message: LICENSING_RECORD_REQUIRED_MESSAGE,
      });
    }
  }

  // Rule 4: RECREATED requires both recreation_source_ids and recreation_author_note.
  if (input.license_status === 'RECREATED') {
    const sourceIds = parseRecreationSourceIds(input.recreation_source_ids);
    const authorNote = (input.recreation_author_note ?? '').trim();
    if (sourceIds.length === 0 || authorNote.length === 0) {
      violations.push({
        code: 'RECREATION_FIELDS_REQUIRED',
        field: 'recreation_source_ids',
        message: RECREATION_FIELDS_REQUIRED_MESSAGE,
      });
    }
  }

  // Rule 5: PUBLIC_DOMAIN upload requires a verifiable http(s) source URL.
  if (input.requirePublicDomainUrl && input.license_status === 'PUBLIC_DOMAIN') {
    const url = (input.source_url ?? '').trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      violations.push({
        code: 'SOURCE_URL_REQUIRED',
        field: 'source_url',
        message: PUBLIC_DOMAIN_SOURCE_URL_MESSAGE,
      });
    }
  }

  return violations;
}

export const SOURCE_TYPE_OPTIONS: ReadonlyArray<{ value: SourceType; label: string }> = [
  { value: 'gov_primary_record', label: 'Government Primary Record' },
  { value: 'court_opinion_or_order', label: 'Court Opinion or Order' },
  { value: 'third_party_exhibit', label: 'Third-Party Exhibit' },
  { value: 'historical_public_domain', label: 'Historical Public Domain' },
  { value: 'licensed_media', label: 'Licensed Media' },
  { value: 'in_house_recreation', label: 'In-House Recreation' },
];

export const LICENSE_STATUS_OPTIONS: ReadonlyArray<{ value: LicenseStatus; label: string }> = [
  { value: 'PUBLIC_DOMAIN', label: 'Public Domain' },
  { value: 'LICENSED', label: 'Licensed' },
  { value: 'RECREATED', label: 'Recreated' },
];

export const VERIFICATION_TIER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '1', label: 'Tier 1 — Primary Government / Court Record' },
  { value: '2', label: 'Tier 2 — Secondary Official / Archival' },
  { value: '3', label: 'Tier 3 — Corroborated Public Source' },
  { value: '4', label: 'Tier 4 — Contextual / Background' },
];
