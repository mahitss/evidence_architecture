import { useMemo, useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAdminCases } from '../lib/queries';
import {
  Button,
  Callout,
  Card,
  CaseStatusBadge,
  Input,
  Skeleton,
} from '../components/ui';

type StatusFilter = 'ALL' | 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'RETRACTED';

const STATUS_FILTERS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'IN_REVIEW', label: 'In Review' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'RETRACTED', label: 'Retracted' },
];

function formatCategory(cat: string): string {
  if (cat === 'financial_crime') return 'Financial Crime';
  if (cat === 'historical_public_record') return 'Historical Public Record';
  return cat;
}

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function CaseList(): ReactElement {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = (searchParams.get('status') || 'ALL').toUpperCase();
  const activeStatus: StatusFilter = STATUS_FILTERS.some((f) => f.value === rawStatus)
    ? (rawStatus as StatusFilter)
    : 'ALL';

  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading, isError, error } = useAdminCases({
    status: activeStatus === 'ALL' ? undefined : activeStatus,
    limit: 100,
  });

  const filteredCases = useMemo(() => {
    const items = data?.items ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q),
    );
  }, [data?.items, searchQuery]);

  const handleSelectFilter = (status: StatusFilter) => {
    if (status === 'ALL') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', status);
    }
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-text-primary">Cases</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Manage dossiers across draft, legal review, published, and retracted states.
          </p>
        </div>

        <Link to="/cases/new">
          <Button type="button" variant="primary">
            New case
          </Button>
        </Link>
      </div>

      <Card padding="md">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div role="group" aria-label="Filter cases by status" className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((filter) => {
              const selected = activeStatus === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectFilter(filter.value)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-accent bg-accent text-white'
                      : 'border-border bg-bg-page text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-72">
            <Input
              label="Search cases"
              placeholder="Filter by title or slug..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <p className="mt-3 text-xs text-text-muted">
          Bulk actions are disabled at MVP to ensure individual legal sign-off review per dossier.
        </p>

        {isError ? (
          <div className="mt-4">
            <Callout variant="danger" title="Failed to load cases" headingLevel={2}>
              {error instanceof Error ? error.message : 'Unable to fetch case list.'}
            </Callout>
          </div>
        ) : isLoading ? (
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : filteredCases.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-border bg-bg-page p-8 text-center">
            <p className="text-sm font-medium text-text-primary">No matching cases found</p>
            <p className="mt-1 text-xs text-text-secondary">
              Adjust your status filter or create a new draft dossier.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-text-muted">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Title
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Category
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Evidence
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Last updated
                  </th>
                  <th scope="col" className="py-2.5 pl-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredCases.map((item) => (
                  <tr key={item.id} className="hover:bg-bg-page">
                    <td className="py-3 pr-4">
                      <Link
                        to={`/cases/${item.id}/edit`}
                        className="font-serif font-semibold text-text-primary hover:text-accent hover:underline"
                      >
                        {item.title}
                      </Link>
                      <p className="font-mono text-xs text-text-muted">{item.slug}</p>
                    </td>
                    <td className="px-3 py-3">
                      <CaseStatusBadge status={item.status} />
                    </td>
                    <td className="px-3 py-3 text-text-secondary">
                      {formatCategory(item.category)}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-text-secondary">
                      {item.evidence_count}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-text-secondary">
                      {formatDate(item.updated_at)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link to={`/cases/${item.id}/edit`}>
                          <Button type="button" size="sm" variant="secondary">
                            Edit
                          </Button>
                        </Link>
                        <Link to={`/cases/${item.id}/edit?tab=preview`}>
                          <Button type="button" size="sm" variant="ghost">
                            Preview
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
