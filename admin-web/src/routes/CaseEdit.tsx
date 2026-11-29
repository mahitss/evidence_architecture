import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  generateIdempotencyKey,
  type RecordLegalReviewPayload,
  type UploadEvidencePayload,
} from '../lib/api';
import {
  useAdminCase,
  usePublishCase,
  useRecordLegalReview,
  useRetractCase,
  useUpdateCase,
  useUpdateEvidence,
  useUploadEvidence,
} from '../lib/queries';
import {
  extractGenuineGapsNote,
  serializeGenuineGapsNote,
  type CaseCategory,
  type CaseStatus,
  type EvidenceMetadata,
  type LicenseStatus,
  type SourceType,
  type TimelineEvent,
} from '../lib/schemas';
import { EvidenceUploadDialog } from '../components/admin/EvidenceUploadDialog';
import { LegalReviewChecklist } from '../components/admin/LegalReviewChecklist';
import { useProcessingStatusPoller } from '../components/admin/ProcessingStatusPoller';
import { evaluatePublishReadiness, PublishGate } from '../components/admin/PublishGate';
import {
  LICENSE_STATUS_OPTIONS,
  SOURCE_TYPE_OPTIONS,
  validateEvidencePolicy,
  VERIFICATION_TIER_OPTIONS,
} from '../components/admin/Q5Validator';
import { SourcePreview } from '../components/admin/SourcePreview';
import {
  Button,
  Callout,
  Card,
  CaseStatusBadge,
  Dialog,
  Input,
  LicenseStatusBadge,
  ProcessingStatusBadge,
  Select,
  Skeleton,
  Textarea,
  useToast,
  VerificationTierBadge,
} from '../components/ui';

type EditTab = 'basics' | 'evidence' | 'timeline' | 'legal' | 'preview';

const VALID_TABS: ReadonlyArray<EditTab> = ['basics', 'evidence', 'timeline', 'legal', 'preview'];
const STATUS_STEPS: ReadonlyArray<CaseStatus> = [
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'RETRACTED',
];

function getReaderBaseUrl(): string {
  const configured = import.meta.env.VITE_READER_URL ?? import.meta.env.VITE_READER_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return '';
}

function EvidenceFileIcon({ mimeType }: { mimeType: string }): ReactElement {
  const isImage = mimeType.startsWith('image/');
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-bg-page font-mono text-[10px] font-bold uppercase text-text-secondary"
    >
      {isImage ? 'IMG' : 'PDF'}
    </span>
  );
}

export function CaseEdit(): ReactElement {
  const { id } = useParams<{ id: string }>();
  const caseId = id ?? '';
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const rawTab = (searchParams.get('tab') || 'basics') as EditTab;
  const activeTab: EditTab = VALID_TABS.includes(rawTab) ? rawTab : 'basics';

  const setActiveTab = (next: EditTab) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: true });
  };

  const caseQuery = useAdminCase(caseId);
  const updateCase = useUpdateCase(caseId);
  const uploadEvidence = useUploadEvidence(caseId);
  const updateEvidence = useUpdateEvidence(caseId);
  const recordReview = useRecordLegalReview(caseId);
  const publishCase = usePublishCase(caseId);
  const retractCase = useRetractCase(caseId);

  // Basics form state
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<CaseCategory>('financial_crime');
  const [jurisdiction, setJurisdiction] = useState('US');
  const [basicsError, setBasicsError] = useState<string | null>(null);

  // Genuine gaps note (Tab 4)
  const [genuineGapsNote, setGenuineGapsNote] = useState('');
  const [gapsError, setGapsError] = useState<string | null>(null);

  // Timeline state (Tab 3)
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDescription, setNewEventDescription] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [deleteTargetEvent, setDeleteTargetEvent] = useState<TimelineEvent | null>(null);

  // Evidence dialogs
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadServerError, setUploadServerError] = useState<string | null>(null);
  const [editingEvidence, setEditingEvidence] = useState<EvidenceMetadata | null>(null);
  const [editEvTitle, setEditEvTitle] = useState('');
  const [editEvSourceType, setEditEvSourceType] = useState<SourceType>('gov_primary_record');
  const [editEvLicenseStatus, setEditEvLicenseStatus] = useState<LicenseStatus>('PUBLIC_DOMAIN');
  const [editEvTier, setEditEvTier] = useState('1');
  const [editEvCitation, setEditEvCitation] = useState('');
  const [editEvUrl, setEditEvUrl] = useState('');
  const [editEvLicensingId, setEditEvLicensingId] = useState('');
  const [editEvRecNote, setEditEvRecNote] = useState('');
  const [editEvError, setEditEvError] = useState<string | null>(null);

  // Legal review & publish / retract dialogs
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewServerError, setReviewServerError] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [retractDialogOpen, setRetractDialogOpen] = useState(false);
  const [retractReason, setRetractReason] = useState('');
  const [retractError, setRetractError] = useState<string | null>(null);

  const publishKeyRef = useRef<string>(generateIdempotencyKey());
  const hydratedCaseIdRef = useRef<string | null>(null);

  const caseData = caseQuery.data;

  useEffect(() => {
    if (!caseData) return;
    setSlug(caseData.slug);
    setTitle(caseData.title);
    setSummary(caseData.official_briefing);
    setCategory(caseData.category);
    setJurisdiction(caseData.jurisdiction || 'US');
    setGenuineGapsNote(extractGenuineGapsNote(caseData.genuine_gaps));

    if (hydratedCaseIdRef.current !== caseData.id) {
      hydratedCaseIdRef.current = caseData.id;
      setTimelineEvents(caseData.timeline_events ?? []);
    }
  }, [caseData]);

  // Processing status poller for Tab 2
  const poller = useProcessingStatusPoller({
    evidenceItems: caseData?.evidence_items ?? [],
    onPoll: () => caseQuery.refetch(),
    enabled: Boolean(caseData),
  });

  const readiness = useMemo(() => {
    if (!caseData) return null;
    return evaluatePublishReadiness(caseData, timelineEvents.length);
  }, [caseData, timelineEvents.length]);

  const savedGapsText = caseData ? extractGenuineGapsNote(caseData.genuine_gaps).trim() : '';
  const hasGenuineGapsRecorded =
    savedGapsText.length > 0 || genuineGapsNote.trim().length > 0;

  // --- Handlers ---

  const handleSaveBasics = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBasicsError(null);
    try {
      await updateCase.mutateAsync({
        payload: {
          slug: slug.trim(),
          title: title.trim(),
          summary: summary.trim(),
          official_briefing: summary.trim(),
          category,
          jurisdiction: jurisdiction.trim() || 'US',
        },
      });
      showToast('Case basics saved.', 'success');
    } catch (err) {
      setBasicsError(err instanceof Error ? err.message : 'Failed to save case basics.');
    }
  };

  const handleSaveGenuineGaps = async () => {
    setGapsError(null);
    const trimmed = genuineGapsNote.trim();
    if (!trimmed) {
      setGapsError('Document genuine evidentiary gaps before requesting legal review.');
      return;
    }
    try {
      await updateCase.mutateAsync({
        payload: {
          genuine_gaps: serializeGenuineGapsNote(trimmed),
        },
      });
      showToast('Genuine gaps note saved.', 'success');
    } catch (err) {
      setGapsError(err instanceof Error ? err.message : 'Failed to save genuine gaps note.');
    }
  };

  const handleUploadEvidence = async (
    payload: UploadEvidencePayload,
    idempotencyKey: string,
  ) => {
    setUploadServerError(null);
    try {
      await uploadEvidence.mutateAsync({ payload, idempotencyKey });
      showToast('Evidence uploaded. Extraction queued.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Evidence upload failed.';
      setUploadServerError(msg);
      throw err;
    }
  };

  const openEditEvidence = (ev: EvidenceMetadata) => {
    setEditingEvidence(ev);
    setEditEvTitle(ev.title);
    setEditEvSourceType(ev.source_type);
    setEditEvLicenseStatus(ev.license_status);
    setEditEvTier(String(ev.verification_tier));
    setEditEvCitation(ev.source_citation || '');
    setEditEvUrl(ev.source_url || '');
    setEditEvLicensingId(ev.licensing_record_id || '');
    setEditEvRecNote(ev.recreation_author_note || '');
    setEditEvError(null);
  };

  const handleSaveEvidenceEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingEvidence) return;
    setEditEvError(null);

    const violations = validateEvidencePolicy({
      source_type: editEvSourceType,
      license_status: editEvLicenseStatus,
      verification_tier: Number(editEvTier),
      source_url: editEvUrl,
      licensing_record_id: editEvLicensingId,
      recreation_source_ids: editingEvidence.recreation_source_ids ?? [],
      recreation_author_note: editEvRecNote,
      requirePublicDomainUrl: false,
    });
    if (violations[0]) {
      setEditEvError(violations[0].message);
      return;
    }

    try {
      const res = await updateEvidence.mutateAsync({
        evidenceId: editingEvidence.id,
        payload: {
          title: editEvTitle.trim(),
          source_type: editEvSourceType,
          license_status: editEvLicenseStatus,
          verification_tier: Number(editEvTier),
          source_citation: editEvCitation.trim(),
          source_url: editEvUrl.trim() || undefined,
          licensing_record_id:
            editEvLicenseStatus === 'LICENSED' ? editEvLicensingId.trim() : undefined,
          recreation_author_note:
            editEvLicenseStatus === 'RECREATED' ? editEvRecNote.trim() : undefined,
        },
      });
      setEditingEvidence(null);
      if (res.re_review_triggered) {
        showToast('Evidence updated. Case moved to IN_REVIEW for re-approval.', 'warning');
      } else {
        showToast('Evidence metadata updated.', 'success');
      }
    } catch (err) {
      setEditEvError(err instanceof Error ? err.message : 'Failed to update evidence.');
    }
  };

  const handleAddTimelineEvent = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newEventDate.trim() || !newEventTitle.trim()) return;
    const nextEvent: TimelineEvent = {
      id: generateIdempotencyKey(),
      date: newEventDate.trim(),
      title: newEventTitle.trim(),
      description: newEventDescription.trim(),
      order_index: timelineEvents.length,
    };
    setTimelineEvents((prev) => [...prev, nextEvent]);
    setNewEventDate('');
    setNewEventTitle('');
    setNewEventDescription('');
    showToast('Timeline event added.', 'success');
  };

  const moveTimelineEvent = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= timelineEvents.length) return;
    setTimelineEvents((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      if (!moved) return prev;
      copy.splice(targetIndex, 0, moved);
      return copy.map((ev, idx) => ({ ...ev, order_index: idx }));
    });
  };

  const handleDropTimeline = (targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      return;
    }
    setTimelineEvents((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(draggedIndex, 1);
      if (!moved) return prev;
      copy.splice(targetIndex, 0, moved);
      return copy.map((ev, idx) => ({ ...ev, order_index: idx }));
    });
    setDraggedIndex(null);
  };

  const handleConfirmDeleteTimeline = () => {
    if (!deleteTargetEvent) return;
    setTimelineEvents((prev) =>
      prev
        .filter((ev) => ev.id !== deleteTargetEvent.id)
        .map((ev, idx) => ({ ...ev, order_index: idx })),
    );
    setDeleteTargetEvent(null);
    showToast('Timeline event removed.', 'info');
  };

  const handleRecordLegalReview = async (
    payload: RecordLegalReviewPayload,
    idempotencyKey: string,
  ) => {
    setReviewServerError(null);
    try {
      await recordReview.mutateAsync({ payload, idempotencyKey });
      showToast(`Legal review (${payload.decision}) recorded.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not record legal review.';
      setReviewServerError(msg);
      throw err;
    }
  };

  const handlePublish = async () => {
    setPublishError(null);
    try {
      await publishCase.mutateAsync({ idempotencyKey: publishKeyRef.current });
      publishKeyRef.current = generateIdempotencyKey();
      showToast('Case published and indexed for readers.', 'success');
      setActiveTab('preview');
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        // Surface exact PostgreSQL trigger rejection message verbatim
        setPublishError(err.message);
      } else if (err instanceof Error) {
        setPublishError(err.message);
      } else {
        setPublishError('Publish failed.');
      }
      publishKeyRef.current = generateIdempotencyKey();
    }
  };

  const handleRetract = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRetractError(null);
    const trimmed = retractReason.trim();
    if (!trimmed) {
      setRetractError('A retraction reason is required for the public audit trail.');
      return;
    }
    try {
      await retractCase.mutateAsync({ reason: trimmed });
      setRetractDialogOpen(false);
      setRetractReason('');
      showToast('Case retracted from public reader.', 'warning');
    } catch (err) {
      setRetractError(err instanceof Error ? err.message : 'Failed to retract case.');
    }
  };

  if (caseQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (caseQuery.isError || !caseData || !readiness) {
    return (
      <Callout variant="danger" title="Could not load case dossier" headingLevel={2}>
        <p>
          {caseQuery.error instanceof Error
            ? caseQuery.error.message
            : 'The requested case could not be found.'}
        </p>
        <div className="mt-3">
          <Link to="/cases">
            <Button type="button" variant="secondary" size="sm">
              Back to cases
            </Button>
          </Link>
        </div>
      </Callout>
    );
  }

  const activeReview = caseData.published_legal_review ?? caseData.latest_legal_review ?? null;
  const basicsComplete = readiness.checks.find((c) => c.id === 'basics')?.passed ?? false;
  const evidenceComplete = readiness.checks.find((c) => c.id === 'evidence')?.passed ?? false;
  const timelineComplete = readiness.checks.find((c) => c.id === 'timeline')?.passed ?? false;
  const legalComplete = readiness.checks.find((c) => c.id === 'legal_review')?.passed ?? false;

  const tabItems: Array<{ id: EditTab; label: string; completed?: boolean }> = [
    { id: 'basics', label: 'Basics', completed: basicsComplete },
    { id: 'evidence', label: `Evidence (${caseData.evidence_items.length})`, completed: evidenceComplete },
    { id: 'timeline', label: `Timeline (${timelineEvents.length})`, completed: timelineComplete },
    { id: 'legal', label: 'Legal Review & Publish', completed: legalComplete },
    { id: 'preview', label: 'Preview' },
  ];

  const readerUrl = `${getReaderBaseUrl()}/cases/${encodeURIComponent(caseData.slug)}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-serif text-2xl font-bold text-text-primary">
              {caseData.title}
            </h1>
            <CaseStatusBadge status={caseData.status} />
          </div>
          <p className="mt-1 font-mono text-xs text-text-muted">
            /{caseData.slug} · ID {caseData.id}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {caseData.status === 'PUBLISHED' ? (
            <Button
              type="button"
              variant="danger"
              onClick={() => setRetractDialogOpen(true)}
            >
              Retract case
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              disabled={!readiness.canPublish}
              isLoading={publishCase.isPending}
              onClick={handlePublish}
              title={
                readiness.canPublish
                  ? 'Publish case to public reader'
                  : readiness.blockers.join(' ')
              }
            >
              Publish case
            </Button>
          )}
        </div>
      </div>

      {/* Status Transition Stepper */}
      <ol
        aria-label="Case lifecycle status"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-bg-surface px-4 py-2.5 text-xs"
      >
        {STATUS_STEPS.map((step, idx) => {
          const isCurrent = caseData.status === step;
          return (
            <li key={step} className="flex items-center gap-2">
              {idx > 0 ? (
                <span aria-hidden="true" className="text-text-muted">
                  →
                </span>
              ) : null}
              <span
                className={`rounded px-2 py-0.5 font-mono font-medium ${
                  isCurrent
                    ? 'bg-accent text-white'
                    : 'bg-bg-elevated text-text-secondary'
                }`}
              >
                {step.replace('_', ' ')}
              </span>
            </li>
          );
        })}
      </ol>

      {publishError ? (
        <Callout variant="danger" title="Publish rejected" headingLevel={2}>
          {publishError}
        </Callout>
      ) : null}

      {/* 5-Tab Bar with Completion Indicators */}
      <div
        role="tablist"
        aria-label="Case authoring sections"
        className="flex flex-wrap gap-1 border-b border-border"
      >
        {tabItems.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                selected
                  ? 'border-accent text-accent'
                  : 'border-transparent text-text-secondary hover:border-border hover:text-text-primary'
              }`}
            >
              <span>{tab.label}</span>
              {tab.completed !== undefined ? (
                <span
                  aria-label={tab.completed ? 'Complete' : 'Incomplete'}
                  className={
                    tab.completed
                      ? 'inline-flex h-4 w-4 items-center justify-center rounded-full bg-tier1-bg font-mono text-[10px] font-bold text-tier1-text'
                      : 'inline-flex h-4 w-4 items-center justify-center rounded-full bg-bg-elevated font-mono text-[10px] text-text-muted'
                  }
                >
                  {tab.completed ? '✓' : '·'}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BASICS */}
      {activeTab === 'basics' ? (
        <section
          role="tabpanel"
          id="panel-basics"
          aria-labelledby="tab-basics"
          className="space-y-4"
        >
          <Card padding="lg">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Case Basics
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              Core dossier metadata. Published cases must be retracted before modifying basic fields.
            </p>

            <form onSubmit={handleSaveBasics} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Input
                  label="Slug"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Select
                  label="Category"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CaseCategory)}
                  options={[
                    { value: 'financial_crime', label: 'Financial Crime' },
                    { value: 'historical_public_record', label: 'Historical Public Record' },
                  ]}
                />
                <Input
                  label="Jurisdiction"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                />
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-text-primary">
                    Current Status
                  </span>
                  <div className="flex h-10 items-center rounded-md border border-border bg-bg-page px-3">
                    <CaseStatusBadge status={caseData.status} />
                  </div>
                </div>
              </div>

              <Textarea
                label="Summary / Official Briefing"
                required
                rows={6}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />

              {basicsError ? (
                <Callout variant="danger" title="Save failed" headingLevel={3}>
                  {basicsError}
                </Callout>
              ) : null}

              <div className="flex justify-end border-t border-border-subtle pt-4">
                <Button type="submit" variant="primary" isLoading={updateCase.isPending}>
                  Save Basics
                </Button>
              </div>
            </form>
          </Card>
        </section>
      ) : null}

      {/* TAB 2: EVIDENCE */}
      {activeTab === 'evidence' ? (
        <section
          role="tabpanel"
          id="panel-evidence"
          aria-labelledby="tab-evidence"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-semibold text-text-primary">
                Evidence Repository
              </h2>
              <p className="text-xs text-text-secondary">
                All evidence items must pass Q5 provenance checks and finish document extraction before publish.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setUploadServerError(null);
                setUploadDialogOpen(true);
              }}
            >
              Add evidence
            </Button>
          </div>

          {poller.isPolling ? (
            <Callout variant="info" title="Document extraction in progress" headingLevel={3}>
              {poller.pendingCount} evidence item{poller.pendingCount === 1 ? '' : 's'} currently
              processing. Checking automatically every 3 seconds...
            </Callout>
          ) : null}

          {poller.timedOut ? (
            <Callout variant="warning" title="Processing is taking longer than expected" headingLevel={3}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  Extraction has been running for over 60 seconds. Use manual refresh to check
                  updated status.
                </span>
                <Button type="button" size="sm" variant="secondary" onClick={poller.manualRefresh}>
                  Refresh status
                </Button>
              </div>
            </Callout>
          ) : null}

          {poller.failedCount > 0 ? (
            <Callout variant="danger" title="Extraction failed" headingLevel={3}>
              {poller.failedCount} evidence item{poller.failedCount === 1 ? '' : 's'} failed text
              extraction and must be replaced or reprocessed before publication.
            </Callout>
          ) : null}

          {caseData.evidence_items.length === 0 ? (
            <Card padding="lg" className="text-center">
              <p className="text-sm font-medium text-text-primary">
                No evidence attached to this dossier yet.
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                Upload a primary court record, government filing, or licensed exhibit to begin.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {caseData.evidence_items.map((item) => (
                <Card key={item.id} padding="md">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <EvidenceFileIcon mimeType={item.mime_type} />
                      <div className="min-w-0">
                        <h3 className="font-serif text-base font-semibold text-text-primary">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 font-mono text-xs text-text-muted">
                          {item.source_type} · {(item.byte_size / 1024).toFixed(1)} KB
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <VerificationTierBadge tier={item.verification_tier} />
                          <LicenseStatusBadge status={item.license_status} />
                          <ProcessingStatusBadge status={item.processing_status} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditEvidence(item)}
                      >
                        Edit metadata
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 3: TIMELINE */}
      {activeTab === 'timeline' ? (
        <section
          role="tabpanel"
          id="panel-timeline"
          aria-labelledby="tab-timeline"
          className="space-y-4"
        >
          <Card padding="lg">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Chronological Timeline
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              Record at least one dated milestone. Reorder events via drag-and-drop or the accessible
              Move Up / Move Down controls.
            </p>

            <form
              onSubmit={handleAddTimelineEvent}
              className="mt-4 grid gap-3 rounded-lg border border-border bg-bg-page p-4 sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <Input
                  label="Event Date"
                  type="date"
                  required
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  label="Event Title"
                  required
                  placeholder="e.g., Indictment unsealed in S.D.N.Y."
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                />
              </div>
              <div className="sm:col-span-6">
                <Textarea
                  label="Event Description"
                  rows={2}
                  placeholder="Factual description grounded in attached evidence..."
                  value={newEventDescription}
                  onChange={(e) => setNewEventDescription(e.target.value)}
                />
              </div>
              <div className="flex justify-end sm:col-span-6">
                <Button type="submit" variant="primary" size="sm">
                  Add timeline event
                </Button>
              </div>
            </form>

            {timelineEvents.length === 0 ? (
              <p className="mt-4 text-sm text-text-secondary">
                No timeline events recorded yet. Add at least 1 event to satisfy the publish gate.
              </p>
            ) : (
              <ol className="mt-4 space-y-2.5">
                {timelineEvents.map((ev, index) => (
                  <li
                    key={ev.id}
                    draggable
                    onDragStart={() => setDraggedIndex(index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropTimeline(index)}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-bg-surface p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          title="Drag to reorder"
                          className="cursor-grab font-mono text-xs text-text-muted"
                        >
                          ⋮⋮
                        </span>
                        <span className="font-mono text-xs font-semibold text-accent">
                          {ev.date}
                        </span>
                        <h3 className="font-serif text-sm font-semibold text-text-primary">
                          {ev.title}
                        </h3>
                      </div>
                      {ev.description ? (
                        <p className="mt-1 pl-6 text-sm text-text-secondary">{ev.description}</p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={index === 0}
                        aria-label={`Move ${ev.title} up`}
                        onClick={() => moveTimelineEvent(index, -1)}
                      >
                        Up
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={index === timelineEvents.length - 1}
                        aria-label={`Move ${ev.title} down`}
                        onClick={() => moveTimelineEvent(index, 1)}
                      >
                        Down
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleteTargetEvent(ev)}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </section>
      ) : null}

      {/* TAB 4: LEGAL REVIEW & PUBLISH */}
      {activeTab === 'legal' ? (
        <section
          role="tabpanel"
          id="panel-legal"
          aria-labelledby="tab-legal"
          className="space-y-5"
        >
          <PublishGate readiness={readiness} caseStatus={caseData.status} />

          {/* Genuine Gaps Note — required before legal review */}
          <Card padding="lg">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Genuine Evidentiary Gaps Note
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              Required before recording a legal review. State clearly what records remain sealed,
              missing, or unresolved in the public archive.
            </p>
            <div className="mt-3 space-y-3">
              <Textarea
                label="Genuine Gaps Disclosure"
                required
                rows={4}
                placeholder="One gap per line — e.g., Grand jury transcripts remain sealed under Fed. R. Crim. P. 6(e)."
                value={genuineGapsNote}
                onChange={(e) => {
                  setGenuineGapsNote(e.target.value);
                  setGapsError(null);
                }}
              />
              {gapsError ? (
                <p role="alert" className="text-xs text-danger-text">
                  {gapsError}
                </p>
              ) : null}
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  isLoading={updateCase.isPending}
                  onClick={handleSaveGenuineGaps}
                >
                  Save genuine gaps note
                </Button>
              </div>
            </div>
          </Card>

          {/* Legal Review Card */}
          <Card padding="lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-semibold text-text-primary">
                  Legal Review Sign-Off
                </h2>
                <p className="mt-1 text-xs text-text-secondary">
                  Publishing is enforced by PostgreSQL trigger{' '}
                  <code className="font-mono">enforce_legal_review_before_publish</code>. There is
                  no bypass path.
                </p>
              </div>

              {!activeReview || activeReview.decision !== 'APPROVED' ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={!hasGenuineGapsRecorded}
                  onClick={() => {
                    setReviewServerError(null);
                    setReviewDialogOpen(true);
                  }}
                >
                  {activeReview ? 'Record new review' : 'Record legal review'}
                </Button>
              ) : null}
            </div>

            {!hasGenuineGapsRecorded ? (
              <div className="mt-4">
                <Callout variant="warning" title="Genuine gaps note required first" headingLevel={3}>
                  Document genuine evidentiary gaps above before recording a legal review.
                </Callout>
              </div>
            ) : null}

            {!activeReview ? (
              <div className="mt-4 rounded-lg border border-dashed border-border bg-bg-page p-6 text-center">
                <p className="font-serif text-base font-semibold text-text-primary">
                  Legal review required
                </p>
                <p className="mt-1 text-xs text-text-secondary">
                  No legal review has been recorded for this dossier yet. Record an APPROVED review
                  from external counsel to unlock publication.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg border border-border bg-bg-page p-4">
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-medium text-text-muted">Decision</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-text-primary">
                        {activeReview.decision}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-text-muted">
                        External Counsel Ref
                      </dt>
                      <dd className="mt-0.5 font-mono text-text-primary">
                        {activeReview.external_counsel_ref}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-text-muted">
                        Prohibited Checklist Passed
                      </dt>
                      <dd className="mt-0.5 font-mono text-text-primary">
                        {activeReview.prohibited_checklist_passed ? 'YES' : 'NO'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-text-muted">Reviewed At</dt>
                      <dd className="mt-0.5 font-mono text-xs text-text-secondary">
                        {activeReview.reviewed_at}
                      </dd>
                    </div>
                  </dl>
                </div>

                {activeReview.decision === 'REJECTED' ? (
                  <Callout variant="danger" title="Legal review REJECTED — publish blocked" headingLevel={3}>
                    External counsel rejected publication ({activeReview.external_counsel_ref}).
                    Address the legal findings and record a new APPROVED review before publishing.
                  </Callout>
                ) : null}

                {activeReview.decision === 'APPROVED' && caseData.status !== 'PUBLISHED' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-tier1-border bg-tier1-bg p-4">
                    <div>
                      <p className="font-medium text-tier1-text">
                        Legal review APPROVED ({activeReview.external_counsel_ref})
                      </p>
                      <p className="text-xs text-tier1-text">
                        {readiness.canPublish
                          ? 'All publish preconditions are satisfied.'
                          : 'Complete remaining preconditions above to enable publish.'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      disabled={!readiness.canPublish}
                      isLoading={publishCase.isPending}
                      onClick={handlePublish}
                    >
                      Publish case
                    </Button>
                  </div>
                ) : null}

                {caseData.status === 'PUBLISHED' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-bg-page p-4">
                    <div>
                      <p className="font-medium text-text-primary">
                        Case is currently PUBLISHED
                      </p>
                      <p className="text-xs text-text-secondary">
                        Retracting removes this dossier from reader routes and Meilisearch immediately.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => setRetractDialogOpen(true)}
                    >
                      Retract case
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </Card>
        </section>
      ) : null}

      {/* TAB 5: PREVIEW */}
      {activeTab === 'preview' ? (
        <section
          role="tabpanel"
          id="panel-preview"
          aria-labelledby="tab-preview"
          className="space-y-4"
        >
          {caseData.status !== 'PUBLISHED' ? (
            <Callout variant="warning" title="PREVIEW — NOT YET PUBLISHED" headingLevel={2}>
              This dossier is currently in <strong>{caseData.status}</strong> status and is not
              visible to public readers.
            </Callout>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-tier1-border bg-tier1-bg px-4 py-3 text-sm text-tier1-text">
              <span>This dossier is live in the public reader.</span>
              <a
                href={readerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                Open in reader
              </a>
            </div>
          )}

          <Card padding="lg" className="space-y-6">
            <header className="border-b border-border pb-4">
              <p className="font-mono text-xs uppercase tracking-wider text-text-muted">
                {caseData.category.replace(/_/g, ' ')} · {caseData.jurisdiction}
              </p>
              <h2 className="mt-1 font-serif text-3xl font-bold text-text-primary">
                {caseData.title}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-text-primary">
                {caseData.official_briefing}
              </p>
            </header>

            {genuineGapsNote.trim() ? (
              <Callout variant="info" title="Documented Evidentiary Gaps" headingLevel={3}>
                <p className="whitespace-pre-line">{genuineGapsNote}</p>
              </Callout>
            ) : null}

            {timelineEvents.length > 0 ? (
              <div>
                <h3 className="font-serif text-lg font-semibold text-text-primary">Timeline</h3>
                <ol className="mt-3 space-y-2 border-l-2 border-border pl-4">
                  {timelineEvents.map((ev) => (
                    <li key={ev.id} className="text-sm">
                      <span className="font-mono text-xs font-semibold text-accent">
                        {ev.date}
                      </span>{' '}
                      <strong className="text-text-primary">{ev.title}</strong>
                      {ev.description ? (
                        <p className="text-text-secondary">{ev.description}</p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            <div>
              <h3 className="font-serif text-lg font-semibold text-text-primary">
                Attached Sources &amp; Provenance ({caseData.evidence_items.length})
              </h3>
              <div className="mt-3 space-y-3">
                {caseData.evidence_items.map((ev) => (
                  <SourcePreview key={ev.id} evidence={ev} />
                ))}
              </div>
            </div>
          </Card>
        </section>
      ) : null}

      {/* Evidence Upload Modal */}
      <EvidenceUploadDialog
        open={uploadDialogOpen}
        onClose={() => setUploadDialogOpen(false)}
        onUpload={handleUploadEvidence}
        isUploading={uploadEvidence.isPending}
        serverError={uploadServerError}
      />

      {/* Edit Evidence Metadata Modal */}
      <Dialog
        open={Boolean(editingEvidence)}
        onClose={() => setEditingEvidence(null)}
        title="Edit Evidence Metadata"
        description="Updates metadata only; stored files are immutable."
        maxWidth="lg"
      >
        <form onSubmit={handleSaveEvidenceEdit} className="space-y-4">
          {caseData.status === 'PUBLISHED' ? (
            <Callout variant="warning" title="Re-review warning" headingLevel={3}>
              Editing this evidence will move the case to IN_REVIEW and require re-approval
            </Callout>
          ) : null}

          <Input
            label="Title"
            required
            value={editEvTitle}
            onChange={(e) => setEditEvTitle(e.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Source Type"
              value={editEvSourceType}
              onChange={(e) => setEditEvSourceType(e.target.value as SourceType)}
              options={[...SOURCE_TYPE_OPTIONS]}
            />
            <Select
              label="License Status"
              value={editEvLicenseStatus}
              onChange={(e) => setEditEvLicenseStatus(e.target.value as LicenseStatus)}
              options={[...LICENSE_STATUS_OPTIONS]}
            />
            <Select
              label="Verification Tier"
              value={editEvTier}
              onChange={(e) => setEditEvTier(e.target.value)}
              options={[...VERIFICATION_TIER_OPTIONS]}
            />
          </div>

          <Input
            label="Source URL"
            type="url"
            value={editEvUrl}
            onChange={(e) => setEditEvUrl(e.target.value)}
          />

          {editEvLicenseStatus === 'LICENSED' ? (
            <Input
              label="Licensing Record ID (UUID)"
              value={editEvLicensingId}
              onChange={(e) => setEditEvLicensingId(e.target.value)}
            />
          ) : null}

          {editEvLicenseStatus === 'RECREATED' ? (
            <Input
              label="Recreation Author Note"
              value={editEvRecNote}
              onChange={(e) => setEditEvRecNote(e.target.value)}
            />
          ) : null}

          <Textarea
            label="Source Citation"
            rows={3}
            value={editEvCitation}
            onChange={(e) => setEditEvCitation(e.target.value)}
          />

          {editEvError ? (
            <Callout variant="danger" title="Update blocked" headingLevel={3}>
              {editEvError}
            </Callout>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditingEvidence(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={updateEvidence.isPending}>
              Save Metadata
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Legal Review Dialog */}
      <LegalReviewChecklist
        open={reviewDialogOpen}
        onClose={() => setReviewDialogOpen(false)}
        onSubmit={handleRecordLegalReview}
        isSubmitting={recordReview.isPending}
        serverError={reviewServerError}
      />

      {/* Delete Timeline Event Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTargetEvent)}
        onClose={() => setDeleteTargetEvent(null)}
        title="Delete Timeline Event"
        description="Are you sure you want to remove this timeline milestone?"
        maxWidth="sm"
      >
        <div className="space-y-4">
          {deleteTargetEvent ? (
            <p className="text-sm text-text-secondary">
              <strong className="text-text-primary">{deleteTargetEvent.date}</strong> —{' '}
              {deleteTargetEvent.title}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteTargetEvent(null)}
            >
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={handleConfirmDeleteTimeline}>
              Confirm Delete
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Retract Case Dialog */}
      <Dialog
        open={retractDialogOpen}
        onClose={() => {
          setRetractDialogOpen(false);
          setRetractError(null);
        }}
        title="Retract Published Case"
        description="Retracting immediately removes this case from public reader endpoints and Meilisearch."
        maxWidth="md"
      >
        <form onSubmit={handleRetract} className="space-y-4">
          <Textarea
            label="Retraction Reason"
            required
            rows={4}
            placeholder="State the legal or factual reason for retraction..."
            value={retractReason}
            onChange={(e) => {
              setRetractReason(e.target.value);
              setRetractError(null);
            }}
          />
          {retractError ? (
            <Callout variant="danger" title="Retraction failed" headingLevel={3}>
              {retractError}
            </Callout>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRetractDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" isLoading={retractCase.isPending}>
              Confirm Retraction
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
