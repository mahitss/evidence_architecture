import type { ReactElement } from 'react';
import type { AdminCaseDetail } from '../../lib/schemas';
import { Callout } from '../ui';

export interface PublishReadinessCheck {
  id: 'basics' | 'evidence' | 'timeline' | 'legal_review';
  label: string;
  passed: boolean;
  detail: string;
}

export interface PublishReadinessSummary {
  canPublish: boolean;
  checks: PublishReadinessCheck[];
  blockers: string[];
}

export function evaluatePublishReadiness(
  caseDetail: AdminCaseDetail,
  timelineEventCount: number,
): PublishReadinessSummary {
  const basicsOk =
    caseDetail.title.trim().length >= 3 &&
    caseDetail.slug.trim().length > 0 &&
    caseDetail.official_briefing.trim().length > 0;

  const evidenceCount = caseDetail.evidence_items.length;
  const allCompleted =
    evidenceCount > 0 &&
    caseDetail.evidence_items.every((item) => item.processing_status === 'COMPLETED');
  const pendingOrProcessing = caseDetail.evidence_items.filter(
    (item) =>
      item.processing_status === 'PENDING' || item.processing_status === 'PROCESSING',
  ).length;
  const failedEvidence = caseDetail.evidence_items.filter(
    (item) => item.processing_status === 'FAILED',
  ).length;

  let evidenceDetail = `${evidenceCount} evidence item${evidenceCount === 1 ? '' : 's'} processed`;
  if (evidenceCount === 0) {
    evidenceDetail = 'Upload at least one verified evidence document.';
  } else if (failedEvidence > 0) {
    evidenceDetail = `${failedEvidence} evidence item${failedEvidence === 1 ? '' : 's'} failed extraction.`;
  } else if (pendingOrProcessing > 0) {
    evidenceDetail = `${pendingOrProcessing} evidence item${pendingOrProcessing === 1 ? '' : 's'} still processing.`;
  }

  const timelineOk = timelineEventCount >= 1;
  const timelineDetail = timelineOk
    ? `${timelineEventCount} chronological event${timelineEventCount === 1 ? '' : 's'} recorded`
    : 'Add at least 1 timeline event in the Timeline tab.';

  const activeReview = caseDetail.published_legal_review ?? caseDetail.latest_legal_review ?? null;
  const legalOk = Boolean(
    activeReview &&
      activeReview.decision === 'APPROVED' &&
      activeReview.prohibited_checklist_passed,
  );
  let legalDetail = 'No legal review recorded yet.';
  if (activeReview) {
    if (activeReview.decision === 'REJECTED') {
      legalDetail = `Latest review (${activeReview.external_counsel_ref}) was REJECTED. A new APPROVED review is required.`;
    } else if (activeReview.decision !== 'APPROVED') {
      legalDetail = `Latest review status is ${activeReview.decision}. APPROVED sign-off required.`;
    } else if (!activeReview.prohibited_checklist_passed) {
      legalDetail = 'Prohibited content checklist must be passed before publishing.';
    } else {
      legalDetail = `Approved by counsel ref ${activeReview.external_counsel_ref}.`;
    }
  }

  const checks: PublishReadinessCheck[] = [
    {
      id: 'basics',
      label: 'Case basics & official briefing complete',
      passed: basicsOk,
      detail: basicsOk
        ? 'Title, slug, category, and official briefing are filled.'
        : 'Complete title, slug, and official briefing in Basics.',
    },
    {
      id: 'evidence',
      label: 'Evidence uploaded & extraction COMPLETED',
      passed: allCompleted,
      detail: evidenceDetail,
    },
    {
      id: 'timeline',
      label: 'Chronological timeline populated',
      passed: timelineOk,
      detail: timelineDetail,
    },
    {
      id: 'legal_review',
      label: 'Legal review APPROVED & checklist passed',
      passed: legalOk,
      detail: legalDetail,
    },
  ];

  const blockers = checks.filter((c) => !c.passed).map((c) => c.detail);

  return {
    canPublish: blockers.length === 0 && caseDetail.status !== 'PUBLISHED',
    checks,
    blockers,
  };
}

export interface PublishGateProps {
  readiness: PublishReadinessSummary;
  caseStatus: AdminCaseDetail['status'];
}

export function PublishGate({ readiness, caseStatus }: PublishGateProps): ReactElement {
  return (
    <section aria-label="Publish readiness checklist" className="space-y-3">
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-base font-semibold text-text-primary">
            Publish Gate Preconditions
          </h2>
          <span className="font-mono text-xs text-text-muted">
            {readiness.checks.filter((c) => c.passed).length}/{readiness.checks.length} satisfied
          </span>
        </div>

        <ul className="mt-3 space-y-2">
          {readiness.checks.map((check) => (
            <li
              key={check.id}
              className="flex items-start gap-2.5 rounded border border-border-subtle bg-bg-page px-3 py-2 text-sm"
            >
              <span
                aria-hidden="true"
                className={
                  check.passed
                    ? 'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-tier1-bg font-mono text-xs font-bold text-tier1-text'
                    : 'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-warning-bg font-mono text-xs font-bold text-warning-text'
                }
              >
                {check.passed ? '✓' : '!'}
              </span>
              <div className="min-w-0">
                <p className="font-medium text-text-primary">{check.label}</p>
                <p className="text-xs text-text-secondary">{check.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {caseStatus !== 'PUBLISHED' && readiness.blockers.length > 0 ? (
        <Callout variant="warning" title="Publishing blocked until all preconditions pass" headingLevel={3}>
          <ul className="list-disc pl-5">
            {readiness.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </Callout>
      ) : null}
    </section>
  );
}
