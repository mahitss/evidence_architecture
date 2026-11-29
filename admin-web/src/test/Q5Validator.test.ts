import { describe, expect, it } from 'vitest';
import {
  LICENSING_RECORD_REQUIRED_MESSAGE,
  PUBLIC_DOMAIN_SOURCE_URL_MESSAGE,
  Q5_VIOLATION_MESSAGE,
  RECREATED_TIER_MESSAGE,
  RECREATION_FIELDS_REQUIRED_MESSAGE,
  validateEvidencePolicy,
} from '../components/admin/Q5Validator';

describe('Q5Validator — client-side mirror of backend evidence integrity rules', () => {
  it('blocks third_party_exhibit + PUBLIC_DOMAIN with exact Q5 message', () => {
    const violations = validateEvidencePolicy({
      source_type: 'third_party_exhibit',
      license_status: 'PUBLIC_DOMAIN',
      verification_tier: 2,
      source_url: 'https://example.org/exhibit.pdf',
      requirePublicDomainUrl: true,
    });

    expect(violations).toHaveLength(1);
    expect(violations[0]?.code).toBe('Q5_VIOLATION');
    expect(violations[0]?.message).toBe(Q5_VIOLATION_MESSAGE);
  });

  it('blocks RECREATED evidence claiming Tier 3 or Tier 4', () => {
    const violations = validateEvidencePolicy({
      source_type: 'in_house_recreation',
      license_status: 'RECREATED',
      verification_tier: 3,
      recreation_source_ids: ['11111111-1111-4111-8111-111111111111'],
      recreation_author_note: 'Derived from docket 4:02-cv-03666',
    });

    expect(violations.some((v) => v.code === 'RECREATED_TIER_TOO_HIGH')).toBe(true);
    expect(violations[0]?.message).toBe(RECREATED_TIER_MESSAGE);
  });

  it('requires a valid UUID licensing_record_id for LICENSED evidence', () => {
    const violations = validateEvidencePolicy({
      source_type: 'third_party_exhibit',
      license_status: 'LICENSED',
      verification_tier: 2,
      licensing_record_id: 'not-a-uuid',
    });

    expect(violations).toHaveLength(1);
    expect(violations[0]?.code).toBe('LICENSING_RECORD_REQUIRED');
    expect(violations[0]?.message).toBe(LICENSING_RECORD_REQUIRED_MESSAGE);
  });

  it('requires recreation_source_ids and recreation_author_note for RECREATED evidence', () => {
    const violations = validateEvidencePolicy({
      source_type: 'in_house_recreation',
      license_status: 'RECREATED',
      verification_tier: 2,
      recreation_source_ids: [],
      recreation_author_note: '',
    });

    expect(violations).toHaveLength(1);
    expect(violations[0]?.code).toBe('RECREATION_FIELDS_REQUIRED');
    expect(violations[0]?.message).toBe(RECREATION_FIELDS_REQUIRED_MESSAGE);
  });

  it('requires source_url when uploading PUBLIC_DOMAIN evidence', () => {
    const violations = validateEvidencePolicy({
      source_type: 'gov_primary_record',
      license_status: 'PUBLIC_DOMAIN',
      verification_tier: 1,
      source_url: '',
      requirePublicDomainUrl: true,
    });

    expect(violations).toHaveLength(1);
    expect(violations[0]?.code).toBe('SOURCE_URL_REQUIRED');
    expect(violations[0]?.message).toBe(PUBLIC_DOMAIN_SOURCE_URL_MESSAGE);
  });

  it('accepts valid primary government record and valid licensed third-party exhibit', () => {
    expect(
      validateEvidencePolicy({
        source_type: 'gov_primary_record',
        license_status: 'PUBLIC_DOMAIN',
        verification_tier: 1,
        source_url: 'https://www.sec.gov/litigation/complaints/comp17762.htm',
        requirePublicDomainUrl: true,
      }),
    ).toEqual([]);

    expect(
      validateEvidencePolicy({
        source_type: 'third_party_exhibit',
        license_status: 'LICENSED',
        verification_tier: 2,
        licensing_record_id: '550e8400-e29b-41d4-a716-446655440000',
      }),
    ).toEqual([]);
  });
});
