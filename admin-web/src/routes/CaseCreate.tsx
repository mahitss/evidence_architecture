import { useRef, useState, type ReactElement } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ApiError, generateIdempotencyKey } from '../lib/api';
import type { CaseCategory } from '../lib/schemas';
import { useCreateCase } from '../lib/queries';
import { Button, Callout, Card, Input, Select, Textarea } from '../components/ui';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

interface CaseCreateFormValues {
  title: string;
  slug: string;
  summary: string;
  category: CaseCategory;
  jurisdiction: string;
}

export function CaseCreate(): ReactElement {
  const navigate = useNavigate();
  const createCase = useCreateCase();
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugConflictError, setSlugConflictError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CaseCreateFormValues>({
    defaultValues: {
      title: '',
      slug: '',
      summary: '',
      category: 'financial_crime',
      jurisdiction: 'US',
    },
  });

  const titleReg = register('title', {
    required: 'Case title is required.',
    minLength: { value: 3, message: 'Title must be at least 3 characters.' },
    maxLength: { value: 200, message: 'Title must be 200 characters or fewer.' },
  });

  const slugReg = register('slug', {
    required: 'Slug is required.',
    pattern: {
      value: SLUG_REGEX,
      message: 'Slug must contain only lowercase letters, numbers, and hyphens (^[a-z0-9-]+$).',
    },
  });

  const onSubmit = async (values: CaseCreateFormValues) => {
    setSlugConflictError(null);
    setSubmitError(null);

    try {
      const created = await createCase.mutateAsync({
        payload: {
          slug: values.slug.trim(),
          title: values.title.trim(),
          summary: values.summary.trim(),
          official_briefing: values.summary.trim(),
          category: values.category,
          jurisdiction: values.jurisdiction.trim() || 'US',
          status: 'DRAFT',
        },
        idempotencyKey: idempotencyKeyRef.current,
      });
      idempotencyKeyRef.current = generateIdempotencyKey();
      navigate(`/cases/${created.id}/edit`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        if (err.code === 'IDEMPOTENCY_CONFLICT') {
          setSubmitError(err.message);
        } else {
          setSlugConflictError('This slug is already used');
          // User must pick a new slug, so mint a new key for the revised payload.
          idempotencyKeyRef.current = generateIdempotencyKey();
        }
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to create case.');
      }
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-text-primary">New Case Dossier</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Create a draft case record. Evidence uploads, timeline entries, and legal review are
            configured on the next screen.
          </p>
        </div>
        <Link to="/cases">
          <Button type="button" variant="secondary">
            Back to cases
          </Button>
        </Link>
      </div>

      <Card padding="lg">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="Title"
            required
            placeholder="e.g., Enron Accounting Fraud (2001)"
            error={errors.title?.message}
            {...titleReg}
            onChange={(e) => {
              titleReg.onChange(e);
              if (!slugTouched) {
                setValue('slug', slugifyTitle(e.target.value), { shouldValidate: true });
                setSlugConflictError(null);
              }
            }}
          />

          <Input
            label="Slug"
            required
            placeholder="enron-accounting-fraud-2001"
            hint="Auto-generated from title; editable. Lowercase letters, digits, and hyphens only."
            error={slugConflictError ?? errors.slug?.message}
            {...slugReg}
            onChange={(e) => {
              setSlugTouched(true);
              setSlugConflictError(null);
              slugReg.onChange(e);
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Category"
              required
              options={[
                { value: 'financial_crime', label: 'Financial Crime' },
                { value: 'historical_public_record', label: 'Historical Public Record' },
              ]}
              error={errors.category?.message}
              {...register('category', { required: 'Category is required.' })}
            />

            <Input
              label="Jurisdiction"
              placeholder="US"
              {...register('jurisdiction')}
            />
          </div>

          <Textarea
            label="Summary / Official Briefing"
            required
            rows={5}
            placeholder="Concise, source-backed summary of the public record..."
            error={errors.summary?.message}
            {...register('summary', {
              required: 'Summary is required.',
              minLength: { value: 10, message: 'Summary must be at least 10 characters.' },
            })}
          />

          {submitError ? (
            <Callout variant="danger" title="Could not create case" headingLevel={2}>
              {submitError}
            </Callout>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Link to="/cases">
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </Link>
            <Button type="submit" variant="primary" isLoading={createCase.isPending}>
              Create Draft Case
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
