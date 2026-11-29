import type { ZodType, ZodTypeDef } from 'zod';
import { getAuthToken, notifyUnauthorized } from './auth';
import {
  AdminAuditListResponseSchema,
  AdminCaseDetailSchema,
  AdminCaseListResponseSchema,
  AdminCorrectionsListResponseSchema,
  ApiErrorBodySchema,
  CaseCoreSchema,
  CorrectionItemSchema,
  LegalReviewSchema,
  LoginResponseSchema,
  UpdateEvidenceResponseSchema,
  UploadEvidenceResponseSchema,
  type AdminAuditListResponse,
  type AdminCaseDetail,
  type AdminCaseListResponse,
  type AdminCorrectionsListResponse,
  type CaseCategory,
  type CaseCore,
  type CorrectionItem,
  type LegalDecision,
  type LegalReview,
  type LicenseStatus,
  type LoginResponse,
  type SourceType,
  type UpdateEvidenceResponse,
  type UploadEvidenceResponse,
} from './schemas';

export const IDEMPOTENCY_CONFLICT_MESSAGE =
  'This request was already submitted with different data. Please refresh.';

const DEFAULT_API_BASE = '/api/v1';
const MAX_503_RETRIES = 3;

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    const clean = configured.trim().replace(/\/+$/, '');
    return clean.endsWith('/api/v1') ? clean : `${clean}/api/v1`;
  }
  return DEFAULT_API_BASE;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC4122 v4 fallback for environments lacking crypto.randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export class AuthError extends ApiError {
  constructor(message = 'Session expired', requestId?: string) {
    super(401, 'UNAUTHORIZED', message, requestId);
    this.name = 'AuthError';
  }
}

export class RateLimitError extends ApiError {
  readonly retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number, requestId?: string) {
    super(429, 'RATE_LIMITED', message, requestId);
    this.name = 'RateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class IdempotencyConflictError extends ApiError {
  constructor(requestId?: string) {
    super(409, 'IDEMPOTENCY_CONFLICT', IDEMPOTENCY_CONFLICT_MESSAGE, requestId);
    this.name = 'IdempotencyConflictError';
  }
}

interface ParsedErrorInfo {
  code: string;
  message: string;
  requestId?: string;
}

async function parseErrorResponse(res: Response): Promise<ParsedErrorInfo> {
  const fallback: ParsedErrorInfo = {
    code: `HTTP_${res.status}`,
    message: res.statusText || `Request failed with status ${res.status}`,
  };
  try {
    const text = await res.text();
    if (!text) return fallback;
    const raw: unknown = JSON.parse(text);
    const parsed = ApiErrorBodySchema.safeParse(raw);
    if (!parsed.success) return fallback;
    if (parsed.data.error) {
      return {
        code: parsed.data.error.code,
        message: parsed.data.error.message,
        requestId: parsed.data.error.request_id,
      };
    }
    return {
      code: parsed.data.code ?? fallback.code,
      message: parsed.data.message ?? fallback.message,
    };
  } catch {
    return fallback;
  }
}

function isWriteMethod(method: string): boolean {
  const upper = method.toUpperCase();
  return upper === 'POST' || upper === 'PUT' || upper === 'DELETE';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  schema: ZodType<T, ZodTypeDef, unknown>;
  idempotencyKey?: string;
  requiresAuth?: boolean;
  retryDelayBaseMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions<T>,
): Promise<T> {
  const method = options.method ?? 'GET';
  const requiresAuth = options.requiresAuth ?? true;
  const retryBaseMs = options.retryDelayBaseMs ?? 200;
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  const idempotencyKey = isWriteMethod(method)
    ? options.idempotencyKey ?? generateIdempotencyKey()
    : undefined;

  let attempt = 0;

  while (true) {
    const headers = new Headers();
    headers.set('Accept', 'application/json');

    if (requiresAuth) {
      const token = getAuthToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    if (idempotencyKey) {
      headers.set('Idempotency-Key', idempotencyKey);
    }

    let requestBody: BodyInit | undefined;
    if (options.formData) {
      requestBody = options.formData;
    } else if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      requestBody = JSON.stringify(options.body);
    }

    const res = await fetch(url, {
      method,
      headers,
      body: requestBody,
    });

    if (res.status === 503 && attempt < MAX_503_RETRIES) {
      const delay = retryBaseMs * Math.pow(2, attempt);
      attempt += 1;
      await sleep(delay);
      continue;
    }

    if (!res.ok) {
      const info = await parseErrorResponse(res);

      if (res.status === 401) {
        if (requiresAuth) {
          notifyUnauthorized();
        }
        throw new AuthError(info.message || 'invalid credentials', info.requestId);
      }

      if (res.status === 429) {
        const retryHeader = res.headers.get('Retry-After');
        const retrySeconds = retryHeader ? Math.max(1, Number.parseInt(retryHeader, 10) || 60) : 60;
        throw new RateLimitError(
          info.message || 'Too many requests. Please wait before trying again.',
          retrySeconds,
          info.requestId,
        );
      }

      if (res.status === 409 && info.code === 'IDEMPOTENCY_CONFLICT') {
        throw new IdempotencyConflictError(info.requestId);
      }

      throw new ApiError(res.status, info.code, info.message, info.requestId);
    }

    const rawJson: unknown = await res.json();
    const validated = options.schema.safeParse(rawJson);
    if (!validated.success) {
      throw new ApiError(
        500,
        'SCHEMA_MISMATCH',
        `API response failed schema validation: ${validated.error.issues[0]?.message ?? 'invalid payload'}`,
      );
    }
    return validated.data;
  }
}

// --- Typed endpoint wrappers ---

export interface LoginPayload {
  email: string;
  password: string;
}

export function loginAdmin(payload: LoginPayload): Promise<LoginResponse> {
  return apiRequest('/admin/login', {
    method: 'POST',
    body: payload,
    schema: LoginResponseSchema,
    requiresAuth: false,
  });
}

export interface ListCasesParams {
  status?: string;
  limit?: number;
  offset?: number;
}

export function listAdminCases(params: ListCasesParams = {}): Promise<AdminCaseListResponse> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') {
    qs.set('status', params.status);
  }
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const query = qs.toString();
  return apiRequest(`/admin/cases${query ? `?${query}` : ''}`, {
    method: 'GET',
    schema: AdminCaseListResponseSchema,
  });
}

export function getAdminCase(caseId: string): Promise<AdminCaseDetail> {
  return apiRequest(`/admin/cases/${encodeURIComponent(caseId)}`, {
    method: 'GET',
    schema: AdminCaseDetailSchema,
  });
}

export interface CreateCasePayload {
  slug: string;
  title: string;
  summary: string;
  official_briefing?: string;
  category: CaseCategory;
  jurisdiction?: string;
  eu_origin?: boolean;
  gdpr_verified?: boolean;
  status?: 'DRAFT' | 'IN_REVIEW';
  genuine_gaps?: string[];
}

export function createAdminCase(
  payload: CreateCasePayload,
  idempotencyKey?: string,
): Promise<CaseCore> {
  return apiRequest('/admin/cases', {
    method: 'POST',
    body: payload,
    schema: CaseCoreSchema,
    idempotencyKey,
  });
}

export interface UpdateCasePayload {
  slug?: string;
  title?: string;
  summary?: string;
  official_briefing?: string;
  category?: CaseCategory;
  jurisdiction?: string;
  eu_origin?: boolean;
  gdpr_verified?: boolean;
  genuine_gaps?: string[];
}

export function updateAdminCase(
  caseId: string,
  payload: UpdateCasePayload,
  idempotencyKey?: string,
): Promise<CaseCore> {
  return apiRequest(`/admin/cases/${encodeURIComponent(caseId)}`, {
    method: 'PUT',
    body: payload,
    schema: CaseCoreSchema,
    idempotencyKey,
  });
}

export interface UploadEvidencePayload {
  file: File;
  title: string;
  description?: string;
  source_type: SourceType;
  license_status: LicenseStatus;
  verification_tier: number;
  reported_as_date: string;
  source_url?: string;
  source_citation?: string;
  issuing_authority?: string;
  license_basis_note?: string;
  licensing_record_id?: string;
  recreation_source_ids?: string[];
  recreation_author_note?: string;
}

export function uploadAdminEvidence(
  caseId: string,
  payload: UploadEvidencePayload,
  idempotencyKey?: string,
): Promise<UploadEvidenceResponse> {
  const formData = new FormData();
  formData.append('file', payload.file);
  formData.append('title', payload.title.trim());
  formData.append('source_type', payload.source_type);
  formData.append('license_status', payload.license_status);
  formData.append('verification_tier', String(payload.verification_tier));
  formData.append('reported_as_date', payload.reported_as_date);

  if (payload.description?.trim()) {
    formData.append('description', payload.description.trim());
  }
  if (payload.source_citation?.trim()) {
    formData.append('source_citation', payload.source_citation.trim());
  } else if (payload.description?.trim()) {
    formData.append('source_citation', payload.description.trim());
  }
  if (payload.source_url?.trim()) {
    formData.append('source_url', payload.source_url.trim());
  }
  if (payload.issuing_authority?.trim()) {
    formData.append('issuing_authority', payload.issuing_authority.trim());
  }
  if (payload.license_basis_note?.trim()) {
    formData.append('license_basis_note', payload.license_basis_note.trim());
  }
  if (payload.licensing_record_id?.trim()) {
    formData.append('licensing_record_id', payload.licensing_record_id.trim());
  }
  if (payload.recreation_source_ids && payload.recreation_source_ids.length > 0) {
    formData.append('recreation_source_ids', JSON.stringify(payload.recreation_source_ids));
  }
  if (payload.recreation_author_note?.trim()) {
    formData.append('recreation_author_note', payload.recreation_author_note.trim());
  }

  return apiRequest(`/admin/cases/${encodeURIComponent(caseId)}/evidence`, {
    method: 'POST',
    formData,
    schema: UploadEvidenceResponseSchema,
    idempotencyKey,
  });
}

export interface UpdateEvidencePayload {
  title?: string;
  description?: string;
  source_type?: SourceType;
  verification_tier?: number;
  license_status?: LicenseStatus;
  licensing_record_id?: string;
  recreation_source_ids?: string[];
  recreation_author_note?: string;
  source_citation?: string;
  source_url?: string;
  issuing_authority?: string;
  license_basis_note?: string;
  prohibited_content_cleared?: boolean;
}

export function updateAdminEvidence(
  evidenceId: string,
  payload: UpdateEvidencePayload,
  idempotencyKey?: string,
): Promise<UpdateEvidenceResponse> {
  return apiRequest(`/admin/evidence/${encodeURIComponent(evidenceId)}`, {
    method: 'PUT',
    body: payload,
    schema: UpdateEvidenceResponseSchema,
    idempotencyKey,
  });
}

export interface RecordLegalReviewPayload {
  decision: LegalDecision;
  external_counsel_ref: string;
  prohibited_checklist_passed: boolean;
  genuine_gaps_verified: boolean;
  license_audit_passed: boolean;
  notes: string;
}

export function recordLegalReview(
  caseId: string,
  payload: RecordLegalReviewPayload,
  idempotencyKey?: string,
): Promise<LegalReview> {
  return apiRequest(`/admin/cases/${encodeURIComponent(caseId)}/legal-review`, {
    method: 'POST',
    body: payload,
    schema: LegalReviewSchema,
    idempotencyKey,
  });
}

export function publishAdminCase(
  caseId: string,
  idempotencyKey?: string,
): Promise<CaseCore> {
  return apiRequest(`/admin/cases/${encodeURIComponent(caseId)}/publish`, {
    method: 'POST',
    body: {},
    schema: CaseCoreSchema,
    idempotencyKey,
  });
}

export function retractAdminCase(
  caseId: string,
  reason: string,
  idempotencyKey?: string,
): Promise<CaseCore> {
  return apiRequest(`/admin/cases/${encodeURIComponent(caseId)}/retract`, {
    method: 'POST',
    body: { reason },
    schema: CaseCoreSchema,
    idempotencyKey,
  });
}

export interface ListCorrectionsParams {
  status?: string;
  limit?: number;
  offset?: number;
}

export function listAdminCorrections(
  params: ListCorrectionsParams = {},
): Promise<AdminCorrectionsListResponse> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') {
    qs.set('status', params.status);
  }
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const query = qs.toString();
  return apiRequest(`/admin/corrections${query ? `?${query}` : ''}`, {
    method: 'GET',
    schema: AdminCorrectionsListResponseSchema,
  });
}

export interface UpdateCorrectionPayload {
  status: 'RESOLVED' | 'DISMISSED';
  notes: string;
}

export function updateAdminCorrection(
  correctionId: string,
  payload: UpdateCorrectionPayload,
  idempotencyKey?: string,
): Promise<CorrectionItem> {
  return apiRequest(`/admin/corrections/${encodeURIComponent(correctionId)}`, {
    method: 'PUT',
    body: payload,
    schema: CorrectionItemSchema,
    idempotencyKey,
  });
}

export function listAdminAudit(limit = 5): Promise<AdminAuditListResponse> {
  return apiRequest(`/admin/audit?limit=${limit}`, {
    method: 'GET',
    schema: AdminAuditListResponseSchema,
  });
}
