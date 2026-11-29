import type { ReactElement } from 'react';
import type { EvidenceMetadata } from '../../lib/schemas';
import {
  LICENSE_EXPLANATIONS,
  LicenseStatusBadge,
  ProcessingStatusBadge,
  TIER_DEFINITIONS,
  VerificationTierBadge,
} from '../ui';

export interface SourcePreviewProps {
  evidence: EvidenceMetadata;
}

/**
 * Non-collapsible reader-accurate source & licensing preview panel shown in Tab 5 (Preview).
 * Mirrors the mobile-web reader provenance disclosure so editors see exactly what readers see.
 */
export function SourcePreview({ evidence }: SourcePreviewProps): ReactElement {
  const tierDef = TIER_DEFINITIONS[evidence.verification_tier];
  const licenseDef = LICENSE_EXPLANATIONS[evidence.license_status];

  return (
    <article className="rounded-lg border border-border bg-bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-serif text-base font-semibold text-text-primary">
            {evidence.title}
          </h4>
          {evidence.issuing_authority ? (
            <p className="mt-0.5 text-xs text-text-secondary">
              Issuing authority: {evidence.issuing_authority}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <VerificationTierBadge tier={evidence.verification_tier} />
          <LicenseStatusBadge status={evidence.license_status} />
          <ProcessingStatusBadge status={evidence.processing_status} />
        </div>
      </div>

      {evidence.source_citation ? (
        <p className="mt-2.5 text-sm leading-relaxed text-text-primary">
          {evidence.source_citation}
        </p>
      ) : null}

      <dl className="mt-3 grid gap-2 border-t border-border-subtle pt-3 text-xs sm:grid-cols-2">
        <div>
          <dt className="font-medium text-text-muted">Source Type</dt>
          <dd className="mt-0.5 font-mono text-text-primary">{evidence.source_type}</dd>
        </div>
        <div>
          <dt className="font-medium text-text-muted">Verification Basis</dt>
          <dd className="mt-0.5 text-text-secondary">
            {tierDef ? `${tierDef.label} — ${tierDef.definition}` : `Tier ${evidence.verification_tier}`}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-text-muted">License Basis</dt>
          <dd className="mt-0.5 text-text-secondary">
            {evidence.license_basis_note || licenseDef?.explanation || evidence.license_status}
          </dd>
        </div>
        {evidence.source_url ? (
          <div>
            <dt className="font-medium text-text-muted">Primary Source URL</dt>
            <dd className="mt-0.5 truncate">
              <a
                href={evidence.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent underline hover:text-accent-hover"
              >
                {evidence.source_url}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}
