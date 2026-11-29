import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { useDropzone } from 'react-dropzone';
import { useForm } from 'react-hook-form';
import {
  generateIdempotencyKey,
  type UploadEvidencePayload,
} from '../../lib/api';
import type { LicenseStatus, SourceType } from '../../lib/schemas';
import {
  LICENSE_STATUS_OPTIONS,
  parseRecreationSourceIds,
  SOURCE_TYPE_OPTIONS,
  validateEvidencePolicy,
  VERIFICATION_TIER_OPTIONS,
} from './Q5Validator';
import { Button, Callout, Dialog, Input, Select, Textarea } from '../ui';

const MAX_UPLOAD_BYTES_UI = 50 * 1024 * 1024; // 50 MB UI dropzone cap (backend enforces 25 MB DB cap)

interface EvidenceUploadFormValues {
  title: string;
  description: string;
  source_type: SourceType;
  license_status: LicenseStatus;
  verification_tier: string;
  reported_as_date: string;
  source_url: string;
  issuing_authority: string;
  license_basis_note: string;
  licensing_record_id: string;
  recreation_source_ids: string;
  recreation_author_note: string;
}

export interface EvidenceUploadDialogProps {
  open: boolean;
  onClose: () => void;
  onUpload: (payload: UploadEvidencePayload, idempotencyKey: string) => Promise<void>;
  isUploading: boolean;
  serverError: string | null;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function EvidenceUploadDialog({
  open,
  onClose,
  onUpload,
  isUploading,
  serverError,
}: EvidenceUploadDialogProps): ReactElement {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<EvidenceUploadFormValues>({
    defaultValues: {
      title: '',
      description: '',
      source_type: 'gov_primary_record',
      license_status: 'PUBLIC_DOMAIN',
      verification_tier: '1',
      reported_as_date: todayIsoDate(),
      source_url: '',
      issuing_authority: '',
      license_basis_note: '',
      licensing_record_id: '',
      recreation_source_ids: '',
      recreation_author_note: '',
    },
  });

  const watchedSourceType = watch('source_type');
  const watchedLicenseStatus = watch('license_status');
  const watchedTier = Number(watch('verification_tier') || 1);
  const watchedSourceUrl = watch('source_url');
  const watchedLicensingId = watch('licensing_record_id');
  const watchedRecreationIds = watch('recreation_source_ids');
  const watchedRecreationNote = watch('recreation_author_note');

  // Live policy preview so Q5 and 4x3 matrix violations appear immediately on selection
  const liveViolations = validateEvidencePolicy({
    source_type: watchedSourceType,
    license_status: watchedLicenseStatus,
    verification_tier: watchedTier,
    source_url: watchedSourceUrl,
    licensing_record_id: watchedLicensingId,
    recreation_source_ids: watchedRecreationIds,
    recreation_author_note: watchedRecreationNote,
    requirePublicDomainUrl: false,
  });

  const immediateBlockingViolation = liveViolations.find(
    (v) => v.code === 'Q5_VIOLATION' || v.code === 'RECREATED_TIER_TOO_HIGH',
  );

  useEffect(() => {
    if (open) {
      idempotencyKeyRef.current = generateIdempotencyKey();
      setPolicyError(null);
      setFileError(null);
    }
  }, [open]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setFileError(null);
    const file = acceptedFiles[0];
    if (file) {
      if (file.size > MAX_UPLOAD_BYTES_UI) {
        setFileError('File exceeds maximum allowed size.');
        return;
      }
      setSelectedFile(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    maxSize: MAX_UPLOAD_BYTES_UI,
    accept: {
      'application/pdf': ['.pdf'],
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
    },
    onDropRejected: () => {
      setFileError('Unsupported file or exceeds size limit. Accepted: PDF, JPG, PNG, WEBP (up to 50 MB UI / 25 MB server).');
    },
  });

  const handleResetAndClose = () => {
    if (isUploading || inFlightRef.current) return;
    reset();
    setSelectedFile(null);
    setFileError(null);
    setPolicyError(null);
    idempotencyKeyRef.current = generateIdempotencyKey();
    onClose();
  };

  const onFormSubmit = async (values: EvidenceUploadFormValues) => {
    if (inFlightRef.current || isUploading) {
      return;
    }

    setPolicyError(null);
    setFileError(null);

    // Run full Q5 & integrity policy validation BEFORE touching the API.
    const violations = validateEvidencePolicy({
      source_type: values.source_type,
      license_status: values.license_status,
      verification_tier: Number(values.verification_tier),
      source_url: values.source_url,
      licensing_record_id: values.licensing_record_id,
      recreation_source_ids: values.recreation_source_ids,
      recreation_author_note: values.recreation_author_note,
      requirePublicDomainUrl: true,
    });

    if (violations[0]) {
      setPolicyError(violations[0].message);
      return;
    }

    if (!selectedFile) {
      setFileError('Please select a PDF or image file to upload.');
      return;
    }

    inFlightRef.current = true;
    try {
      const recSourceIds = parseRecreationSourceIds(values.recreation_source_ids);
      await onUpload(
        {
          file: selectedFile,
          title: values.title,
          description: values.description,
          source_type: values.source_type,
          license_status: values.license_status,
          verification_tier: Number(values.verification_tier),
          reported_as_date: values.reported_as_date,
          source_url: values.source_url,
          source_citation: values.description,
          issuing_authority: values.issuing_authority,
          license_basis_note: values.license_basis_note,
          licensing_record_id:
            values.license_status === 'LICENSED' ? values.licensing_record_id : undefined,
          recreation_source_ids:
            values.license_status === 'RECREATED' ? recSourceIds : undefined,
          recreation_author_note:
            values.license_status === 'RECREATED' ? values.recreation_author_note : undefined,
        },
        idempotencyKeyRef.current,
      );
      reset();
      setSelectedFile(null);
      setPolicyError(null);
      idempotencyKeyRef.current = generateIdempotencyKey();
      onClose();
    } catch {
      // Keep idempotencyKeyRef stable so retrying after transient error is idempotent.
    } finally {
      inFlightRef.current = false;
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleResetAndClose}
      title="Add Evidence Item"
      description="Upload a primary record, exhibit, or licensed document. Q5 and provenance rules are validated before upload."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4" noValidate>
        <div>
          <span className="block text-sm font-medium text-text-primary">
            Evidence File <span className="text-danger-text">*</span>
          </span>
          <div
            {...getRootProps()}
            className={`mt-1.5 cursor-pointer rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
              isDragActive
                ? 'border-accent bg-accent-soft'
                : 'border-border bg-bg-page hover:border-text-muted'
            }`}
          >
            <input {...getInputProps()} aria-label="Evidence file upload" />
            {selectedFile ? (
              <div className="space-y-1">
                <p className="font-mono text-sm font-medium text-text-primary">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-text-secondary">
                  {(selectedFile.size / 1024).toFixed(1)} KB — click or drop to replace
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-sm font-medium text-text-primary">
                  Drop a PDF, JPG, PNG, or WEBP file here, or click to browse
                </p>
                <p className="text-xs text-text-muted">
                  Maximum 50 MB UI dropzone (25 MB storage/database enforcement limit)
                </p>
              </div>
            )}
          </div>
          {fileError ? (
            <p role="alert" className="mt-1.5 text-xs text-danger-text">
              {fileError}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Evidence Title"
            required
            placeholder="e.g., SEC Complaint — Exhibit A"
            error={errors.title?.message}
            {...register('title', {
              required: 'Evidence title is required.',
              minLength: { value: 3, message: 'Title must be at least 3 characters.' },
            })}
          />
          <Input
            label="Reported / Retrieved Date"
            type="date"
            required
            error={errors.reported_as_date?.message}
            {...register('reported_as_date', {
              required: 'Date is required.',
            })}
          />
        </div>

        <Textarea
          label="Description / Source Citation"
          rows={2}
          placeholder="Official docket citation, filing number, and contextual summary"
          {...register('description')}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            label="Source Type"
            required
            options={[...SOURCE_TYPE_OPTIONS]}
            {...register('source_type')}
          />
          <Select
            label="License Status"
            required
            options={[...LICENSE_STATUS_OPTIONS]}
            {...register('license_status')}
          />
          <Select
            label="Verification Tier"
            required
            options={[...VERIFICATION_TIER_OPTIONS]}
            {...register('verification_tier')}
          />
        </div>

        {immediateBlockingViolation ? (
          <Callout variant="danger" title="Evidence policy violation" headingLevel={3}>
            {immediateBlockingViolation.message}
          </Callout>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Source URL"
            type="url"
            required={watchedLicenseStatus === 'PUBLIC_DOMAIN'}
            placeholder="https://www.sec.gov/litigation/..."
            hint={
              watchedLicenseStatus === 'PUBLIC_DOMAIN'
                ? 'Required for PUBLIC_DOMAIN evidence.'
                : 'Optional archival URL.'
            }
            {...register('source_url')}
          />
          <Input
            label="Issuing Authority"
            placeholder="e.g., U.S. District Court, S.D.N.Y."
            {...register('issuing_authority')}
          />
        </div>

        {watchedLicenseStatus === 'LICENSED' ? (
          <Input
            label="Licensing Record ID (UUID)"
            required
            placeholder="e.g., 550e8400-e29b-41d4-a716-446655440000"
            hint="Must reference an active row in licensing_records."
            {...register('licensing_record_id')}
          />
        ) : null}

        {watchedLicenseStatus === 'RECREATED' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Recreation Source IDs"
              required
              placeholder="Comma-separated UUIDs of cited sources"
              {...register('recreation_source_ids')}
            />
            <Input
              label="Recreation Author Note"
              required
              placeholder="Describe how this recreation derives from verified sources"
              {...register('recreation_author_note')}
            />
          </div>
        ) : null}

        <Input
          label="License Basis Note"
          placeholder="e.g., 17 U.S.C. § 105 federal government work"
          {...register('license_basis_note')}
        />

        {policyError && (!immediateBlockingViolation || immediateBlockingViolation.message !== policyError) ? (
          <Callout variant="danger" title="Upload blocked by policy check" headingLevel={3}>
            {policyError}
          </Callout>
        ) : null}

        {serverError ? (
          <Callout variant="danger" title="Upload failed" headingLevel={3}>
            {serverError}
          </Callout>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={handleResetAndClose}
            disabled={isUploading}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={isUploading}>
            Upload Evidence
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
