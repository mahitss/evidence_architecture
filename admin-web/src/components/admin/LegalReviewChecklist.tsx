import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import {
  generateIdempotencyKey,
  type RecordLegalReviewPayload,
} from '../../lib/api';
import { Button, Callout, Dialog, Input, Textarea } from '../ui';

export const LEGAL_CHECKLIST_ITEMS = [
  {
    id: 'prohibited_content',
    label:
      'Prohibited content checklist passed — no sealed juvenile records, non-public personal medical/financial identifiers, or prohibited material.',
  },
  {
    id: 'genuine_gaps',
    label:
      'Genuine evidentiary gaps verified — missing records and unresolved ambiguities are explicitly documented.',
  },
  {
    id: 'license_audit',
    label:
      'License and Q5 provenance audit passed — every evidence item has a lawful license status and valid source citation.',
  },
  {
    id: 'defamation_review',
    label:
      'Living-person and defamation legal review completed by external counsel for all statements of fact.',
  },
  {
    id: 'tier_accuracy',
    label:
      'Verification tier classifications (Tiers 1–4) accurately reflect primary record authority.',
  },
] as const;

export interface LegalReviewChecklistProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: RecordLegalReviewPayload, idempotencyKey: string) => Promise<void>;
  isSubmitting: boolean;
  serverError: string | null;
}

export function LegalReviewChecklist({
  open,
  onClose,
  onSubmit,
  isSubmitting,
  serverError,
}: LegalReviewChecklistProps): ReactElement {
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [counselRef, setCounselRef] = useState('');
  const [notes, setNotes] = useState('');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  const allChecklistChecked = LEGAL_CHECKLIST_ITEMS.every((item) => Boolean(checkedMap[item.id]));

  const handleToggle = (id: string) => {
    setCheckedMap((prev) => ({ ...prev, [id]: !prev[id] }));
    setValidationError(null);
  };

  const resetAndClose = () => {
    setValidationError(null);
    idempotencyKeyRef.current = generateIdempotencyKey();
    onClose();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedRef = counselRef.trim();
    const trimmedNotes = notes.trim();

    if (!trimmedRef) {
      setValidationError('External counsel reference is required (e.g., LC-2026-0042).');
      return;
    }
    if (!trimmedNotes) {
      setValidationError('Review notes are required.');
      return;
    }
    if (decision === 'APPROVED' && !allChecklistChecked) {
      setValidationError(
        'All 5 legal checklist items must be checked before recording an APPROVED review.',
      );
      return;
    }

    const payload: RecordLegalReviewPayload = {
      decision,
      external_counsel_ref: trimmedRef,
      prohibited_checklist_passed: Boolean(checkedMap.prohibited_content) && allChecklistChecked,
      genuine_gaps_verified: Boolean(checkedMap.genuine_gaps),
      license_audit_passed: Boolean(checkedMap.license_audit),
      notes: trimmedNotes,
    };

    try {
      await onSubmit(payload, idempotencyKeyRef.current);
      setCounselRef('');
      setNotes('');
      setCheckedMap({});
      setDecision('APPROVED');
      idempotencyKeyRef.current = generateIdempotencyKey();
      onClose();
    } catch {
      // Server error is surfaced via serverError prop; keep the same idempotencyKey for safe retry.
    }
  };

  return (
    <Dialog
      open={open}
      onClose={resetAndClose}
      title="Record Legal Review"
      description="Legal review records are immutable once saved. An APPROVED review with all 5 checklist items passed is required before publication."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text-primary">
            Review Decision <span className="text-danger-text">*</span>
          </legend>
          <div className="flex flex-wrap gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-bg-page px-3.5 py-2 text-sm text-text-primary">
              <input
                type="radio"
                name="legal_decision"
                value="APPROVED"
                checked={decision === 'APPROVED'}
                onChange={() => {
                  setDecision('APPROVED');
                  setValidationError(null);
                }}
              />
              <span className="font-medium">APPROVED</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-bg-page px-3.5 py-2 text-sm text-text-primary">
              <input
                type="radio"
                name="legal_decision"
                value="REJECTED"
                checked={decision === 'REJECTED'}
                onChange={() => {
                  setDecision('REJECTED');
                  setValidationError(null);
                }}
              />
              <span className="font-medium">REJECTED</span>
            </label>
          </div>
        </fieldset>

        <Input
          label="External Counsel Reference"
          required
          placeholder="e.g., COUNSEL-2026-019"
          value={counselRef}
          onChange={(e) => {
            setCounselRef(e.target.value);
            setValidationError(null);
          }}
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text-primary">
            Mandatory Legal &amp; Policy Checklist
            {decision === 'APPROVED' ? (
              <span className="ml-1.5 text-xs font-normal text-text-muted">
                (all 5 required for APPROVED)
              </span>
            ) : null}
          </legend>
          <div className="space-y-2 rounded-md border border-border bg-bg-page p-3">
            {LEGAL_CHECKLIST_ITEMS.map((item) => (
              <label
                key={item.id}
                className="flex cursor-pointer items-start gap-2.5 text-sm text-text-primary"
              >
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-accent"
                  checked={Boolean(checkedMap[item.id])}
                  onChange={() => handleToggle(item.id)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <Textarea
          label="Counsel Review Notes"
          required
          rows={4}
          placeholder="Document legal sign-off basis, caveats, or reasons for rejection..."
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setValidationError(null);
          }}
        />

        {validationError ? (
          <Callout variant="danger" title="Checklist validation error" headingLevel={3}>
            {validationError}
          </Callout>
        ) : null}

        {serverError ? (
          <Callout variant="danger" title="Could not save legal review" headingLevel={3}>
            {serverError}
          </Callout>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button type="button" variant="secondary" onClick={resetAndClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={decision === 'APPROVED' ? 'primary' : 'danger'}
            isLoading={isSubmitting}
          >
            {decision === 'APPROVED' ? 'Record APPROVED Review' : 'Record REJECTED Review'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
