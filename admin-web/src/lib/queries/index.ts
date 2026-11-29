import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AuthError,
  createAdminCase,
  getAdminCase,
  listAdminAudit,
  listAdminCases,
  listAdminCorrections,
  publishAdminCase,
  recordLegalReview,
  retractAdminCase,
  updateAdminCase,
  updateAdminCorrection,
  updateAdminEvidence,
  uploadAdminEvidence,
  type CreateCasePayload,
  type ListCasesParams,
  type ListCorrectionsParams,
  type RecordLegalReviewPayload,
  type UpdateCasePayload,
  type UpdateCorrectionPayload,
  type UpdateEvidencePayload,
  type UploadEvidencePayload,
} from '../api';

export const adminQueryKeys = {
  cases: (params?: ListCasesParams) => ['admin', 'cases', params ?? {}] as const,
  caseDetail: (caseId: string) => ['admin', 'case', caseId] as const,
  corrections: (params?: ListCorrectionsParams) => ['admin', 'corrections', params ?? {}] as const,
  audit: (limit: number) => ['admin', 'audit', limit] as const,
};

export function createAdminQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof AuthError) return false;
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function useAdminCases(params: ListCasesParams = {}) {
  return useQuery({
    queryKey: adminQueryKeys.cases(params),
    queryFn: () => listAdminCases(params),
  });
}

export function useAdminCase(caseId: string | undefined) {
  return useQuery({
    queryKey: adminQueryKeys.caseDetail(caseId ?? ''),
    queryFn: () => getAdminCase(caseId as string),
    enabled: Boolean(caseId),
  });
}

export function useAdminCorrections(params: ListCorrectionsParams = {}) {
  return useQuery({
    queryKey: adminQueryKeys.corrections(params),
    queryFn: () => listAdminCorrections(params),
  });
}

export function useAdminAudit(limit = 5) {
  return useQuery({
    queryKey: adminQueryKeys.audit(limit),
    queryFn: () => listAdminAudit(limit),
  });
}

export function useCreateCase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { payload: CreateCasePayload; idempotencyKey?: string }) =>
      createAdminCase(vars.payload, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateCase(caseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { payload: UpdateCasePayload; idempotencyKey?: string }) =>
      updateAdminCase(caseId, vars.payload, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.caseDetail(caseId) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUploadEvidence(caseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { payload: UploadEvidencePayload; idempotencyKey?: string }) =>
      uploadAdminEvidence(caseId, vars.payload, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.caseDetail(caseId) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
    },
  });
}

export function useUpdateEvidence(caseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      evidenceId: string;
      payload: UpdateEvidencePayload;
      idempotencyKey?: string;
    }) => updateAdminEvidence(vars.evidenceId, vars.payload, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.caseDetail(caseId) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
    },
  });
}

export function useRecordLegalReview(caseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { payload: RecordLegalReviewPayload; idempotencyKey?: string }) =>
      recordLegalReview(caseId, vars.payload, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.caseDetail(caseId) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function usePublishCase(caseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars?: { idempotencyKey?: string }) =>
      publishAdminCase(caseId, vars?.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.caseDetail(caseId) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useRetractCase(caseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { reason: string; idempotencyKey?: string }) =>
      retractAdminCase(caseId, vars.reason, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.caseDetail(caseId) });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cases'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateCorrection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      correctionId: string;
      payload: UpdateCorrectionPayload;
      idempotencyKey?: string;
    }) => updateAdminCorrection(vars.correctionId, vars.payload, vars.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'corrections'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}
