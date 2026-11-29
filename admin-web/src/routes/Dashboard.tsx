import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import {
  useAdminAudit,
  useAdminCases,
  useAdminCorrections,
} from '../lib/queries';
import { Button, Callout, Card, Skeleton } from '../components/ui';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function Dashboard(): ReactElement {
  const casesQuery = useAdminCases({ limit: 100 });
  const correctionsQuery = useAdminCorrections({ status: 'OPEN', limit: 50 });
  const auditQuery = useAdminAudit(5);

  const cases = casesQuery.data?.items ?? [];
  const totalCases = casesQuery.data?.total ?? cases.length;
  const publishedCount = cases.filter((c) => c.status === 'PUBLISHED').length;
  const inReviewCount = cases.filter((c) => c.status === 'IN_REVIEW').length;
  const draftCount = cases.filter((c) => c.status === 'DRAFT').length;
  const pendingCorrections = correctionsQuery.data?.total ?? 0;

  const stats = [
    { label: 'Total cases', value: totalCases },
    { label: 'Published', value: publishedCount },
    { label: 'In Review', value: inReviewCount },
    { label: 'Drafts', value: draftCount },
    { label: 'Pending corrections', value: pendingCorrections },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-text-primary">
            Editorial Dashboard
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Overview of active dossiers, legal review queue, and reader correction submissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/cases?status=PUBLISHED">
            <Button type="button" variant="secondary">
              View published
            </Button>
          </Link>
          <Link to="/cases/new">
            <Button type="button" variant="primary">
              New case
            </Button>
          </Link>
        </div>
      </div>

      {casesQuery.isError ? (
        <Callout variant="danger" title="Could not load case statistics" headingLevel={2}>
          {casesQuery.error instanceof Error ? casesQuery.error.message : 'Request failed.'}
        </Callout>
      ) : null}

      {/* Stats Grid */}
      <section aria-label="Case statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((stat) => (
          <Card key={stat.label} padding="md">
            <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
              {stat.label}
            </p>
            {casesQuery.isLoading || correctionsQuery.isLoading ? (
              <Skeleton className="mt-2 h-8 w-16" />
            ) : (
              <p className="mt-2 font-serif text-3xl font-bold text-text-primary">
                {stat.value}
              </p>
            )}
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Activity (last 5 audit_log entries) */}
        <section aria-label="Recent audit activity" className="lg:col-span-2">
          <Card padding="md">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h2 className="font-serif text-lg font-semibold text-text-primary">
                Recent Activity
              </h2>
              <span className="font-mono text-xs text-text-muted">Last 5 audit entries</span>
            </div>

            {auditQuery.isLoading ? (
              <div className="mt-4 space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : auditQuery.isError ? (
              <p className="mt-4 text-sm text-text-secondary">
                Audit log is currently unavailable.
              </p>
            ) : (auditQuery.data?.items.length ?? 0) === 0 ? (
              <p className="mt-4 text-sm text-text-secondary">
                No recent audit events recorded yet.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-border-subtle">
                {auditQuery.data?.items.slice(0, 5).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs font-semibold text-text-primary">
                        {entry.action}
                      </span>
                      <span className="ml-2 text-xs text-text-secondary">
                        on {entry.entity_type}
                        {entry.entity_id ? ` (${entry.entity_id.slice(0, 8)})` : ''}
                      </span>
                    </div>
                    <time
                      dateTime={entry.created_at}
                      className="font-mono text-xs text-text-muted"
                    >
                      {formatTimestamp(entry.created_at)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        {/* Pending Corrections Card */}
        <section aria-label="Pending corrections">
          <Card padding="md" className="flex h-full flex-col justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-text-primary">
                Pending Corrections
              </h2>
              <p className="mt-2 text-sm text-text-secondary">
                {pendingCorrections === 0
                  ? 'No open reader correction reports awaiting triage.'
                  : `${pendingCorrections} open reader correction ${
                      pendingCorrections === 1 ? 'report requires' : 'reports require'
                    } editorial review.`}
              </p>
            </div>
            <div className="mt-5 border-t border-border-subtle pt-4">
              <Link to="/corrections">
                <Button type="button" variant="secondary" className="w-full">
                  Open Corrections Queue
                </Button>
              </Link>
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}
