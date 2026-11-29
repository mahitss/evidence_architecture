import { useState, type ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { useAdminCorrections, useUpdateCorrection } from '../lib/queries';
import type { CorrectionItem } from '../lib/schemas';
import {
  Button,
  Callout,
  Card,
  CorrectionStatusBadge,
  Drawer,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';

type CorrectionFilter = 'ALL' | 'OPEN' | 'RESOLVED' | 'DISMISSED';

const FILTERS: ReadonlyArray<{ value: CorrectionFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'DISMISSED', label: 'Dismissed' },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function CorrectionsList(): ReactElement {
  const [statusFilter, setStatusFilter] = useState<CorrectionFilter>('ALL');
  const [selectedItem, setSelectedItem] = useState<CorrectionItem | null>(null);
  const [triageNotes, setTriageNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { showToast } = useToast();
  const correctionsQuery = useAdminCorrections({
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    limit: 100,
  });
  const updateCorrection = useUpdateCorrection();

  const openDrawer = (item: CorrectionItem) => {
    setSelectedItem(item);
    setTriageNotes(item.resolution_note ?? '');
    setActionError(null);
  };

  const handleTriage = async (nextStatus: 'RESOLVED' | 'DISMISSED') => {
    if (!selectedItem) return;
    const notes = triageNotes.trim();
    if (!notes) {
      setActionError(
        nextStatus === 'RESOLVED'
          ? 'Please enter resolution notes before marking resolved.'
          : 'Please enter a dismissal reason before dismissing.',
      );
      return;
    }

    setActionError(null);
    try {
      const updated = await updateCorrection.mutateAsync({
        correctionId: selectedItem.id,
        payload: {
          status: nextStatus,
          notes,
        },
      });
      setSelectedItem(updated);
      showToast(
        nextStatus === 'RESOLVED'
          ? `Correction ${selectedItem.ticket_id} marked resolved.`
          : `Correction ${selectedItem.ticket_id} dismissed.`,
        'success',
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update correction.');
    }
  };

  const items = correctionsQuery.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-bold text-text-primary">
          Reader Corrections Queue
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Review factual error reports, licensing challenges, and redaction requests submitted by
          readers.
        </p>
      </div>

      <Card padding="md">
        <div role="group" aria-label="Filter corrections by status" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-accent bg-accent text-white'
                    : 'border-border bg-bg-page text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {correctionsQuery.isError ? (
          <div className="mt-4">
            <Callout variant="danger" title="Failed to load corrections" headingLevel={2}>
              {correctionsQuery.error instanceof Error
                ? correctionsQuery.error.message
                : 'Unable to fetch corrections.'}
            </Callout>
          </div>
        ) : correctionsQuery.isLoading ? (
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-border bg-bg-page p-8 text-center">
            <p className="text-sm font-medium text-text-primary">No correction reports found</p>
            <p className="mt-1 text-xs text-text-secondary">
              No reader submissions match the current status filter.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-text-muted">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Case
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Description
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Submitted
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="py-2.5 pl-3 text-right font-semibold">
                    Triage
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => openDrawer(item)}
                    className="cursor-pointer hover:bg-bg-page"
                  >
                    <td className="py-3 pr-4">
                      <span className="font-mono text-xs font-semibold text-text-primary">
                        {item.case_slug || item.case_id.slice(0, 8)}
                      </span>
                      <p className="font-mono text-[11px] text-text-muted">{item.ticket_id}</p>
                    </td>
                    <td className="max-w-md px-3 py-3 text-text-secondary">
                      <p className="line-clamp-2">{item.description}</p>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-text-secondary">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-3 py-3">
                      <CorrectionStatusBadge status={item.status} />
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrawer(item);
                        }}
                      >
                        Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem ? `Correction ${selectedItem.ticket_id}` : 'Correction Details'}
        description={selectedItem ? `Case: ${selectedItem.case_slug || selectedItem.case_id}` : undefined}
      >
        {selectedItem ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <CorrectionStatusBadge status={selectedItem.status} />
              <Link
                to={`/cases/${selectedItem.case_id}/edit`}
                className="text-sm font-medium text-accent underline hover:text-accent-hover"
              >
                Open case editor →
              </Link>
            </div>

            <dl className="space-y-3 rounded-lg border border-border bg-bg-page p-4 text-sm">
              <div>
                <dt className="text-xs font-medium text-text-muted">Request Type</dt>
                <dd className="mt-0.5 font-mono text-xs text-text-primary">
                  {selectedItem.request_type}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-text-muted">Full Description</dt>
                <dd className="mt-1 whitespace-pre-line text-text-primary">
                  {selectedItem.description}
                </dd>
              </div>
              {selectedItem.supporting_citation ? (
                <div>
                  <dt className="text-xs font-medium text-text-muted">Supporting Citation</dt>
                  <dd className="mt-0.5 text-text-secondary">{selectedItem.supporting_citation}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs font-medium text-text-muted">Requester Contact Email</dt>
                <dd className="mt-0.5 font-mono text-xs text-text-secondary">
                  {selectedItem.requester_contact_email || 'Anonymous (not provided)'}
                </dd>
              </div>
            </dl>

            <Textarea
              label="Resolution / Dismissal Notes"
              required
              rows={4}
              placeholder="Document editorial action taken or reason for dismissal..."
              value={triageNotes}
              onChange={(e) => {
                setTriageNotes(e.target.value);
                setActionError(null);
              }}
            />

            {actionError ? (
              <Callout variant="danger" title="Action failed" headingLevel={3}>
                {actionError}
              </Callout>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-4">
              <Button
                type="button"
                variant="danger"
                isLoading={updateCorrection.isPending}
                onClick={() => handleTriage('DISMISSED')}
              >
                Dismiss
              </Button>
              <Button
                type="button"
                variant="primary"
                isLoading={updateCorrection.isPending}
                onClick={() => handleTriage('RESOLVED')}
              >
                Resolve
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
