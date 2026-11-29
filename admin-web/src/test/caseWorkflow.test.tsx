import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import {
  apiRequest,
  IDEMPOTENCY_CONFLICT_MESSAGE,
  IdempotencyConflictError,
} from '../lib/api';
import { z } from 'zod';
import {
  server,
  TEST_CASE_APPROVED_ID,
  TEST_CASE_ID,
  TEST_CASE_REJECTED_ID,
} from './mswHandlers';
import { renderAdmin } from './renderAdmin';

describe('Case creation, Q5 client-side blocker, publish gate, and idempotency', () => {
  it('CaseCreate auto-generates slug, surfaces 409 "This slug is already used", and creates valid draft', async () => {
    const user = userEvent.setup();
    renderAdmin({ initialEntries: ['/cases/new'] });

    const titleInput = await screen.findByLabelText(/^title/i);
    const slugInput = screen.getByLabelText(/^slug/i);
    const summaryInput = screen.getByLabelText(/summary/i);

    await user.type(titleInput, 'Taken Slug');
    expect(slugInput).toHaveValue('taken-slug');

    await user.type(summaryInput, 'Official primary court record summary for conflict check.');
    await user.click(screen.getByRole('button', { name: /create draft case/i }));

    expect(await screen.findByText(/this slug is already used/i)).toBeInTheDocument();

    // Fix slug and resubmit
    await user.clear(slugInput);
    await user.type(slugInput, 'valid-new-dossier');
    await user.click(screen.getByRole('button', { name: /create draft case/i }));

    expect(await screen.findByRole('tablist', { name: /case authoring sections/i })).toBeInTheDocument();
  });

  it('CaseEdit Tab 2 blocks third_party_exhibit + PUBLIC_DOMAIN client-side BEFORE hitting the API', async () => {
    let apiUploadCalls = 0;
    server.use(
      http.post('/api/v1/admin/cases/:id/evidence', () => {
        apiUploadCalls += 1;
        return HttpResponse.json(
          { error: { code: 'Q5_VIOLATION', message: 'should never be called' } },
          { status: 400 },
        );
      }),
    );

    const user = userEvent.setup();
    renderAdmin({ initialEntries: [`/cases/${TEST_CASE_ID}/edit?tab=evidence`] });

    await user.click(await screen.findByRole('button', { name: /add evidence/i }));

    await user.type(screen.getByLabelText(/evidence title/i), 'Leaked Third-Party Exhibit');
    await user.selectOptions(screen.getByLabelText(/source type/i), 'third_party_exhibit');
    await user.selectOptions(screen.getByLabelText(/license status/i), 'PUBLIC_DOMAIN');
    await user.type(screen.getByLabelText(/source url/i), 'https://example.org/exhibit.pdf');

    const fileInput = screen.getByLabelText(/evidence file upload/i);
    const pdfFile = new File(['%PDF-1.4 sample'], 'exhibit.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    await user.click(screen.getByRole('button', { name: /upload evidence/i }));

    expect(
      await screen.findByText(
        /Third-party exhibits cannot be PUBLIC_DOMAIN\. Use LICENSED or cite via a Tier 1 court opinion\./i,
      ),
    ).toBeInTheDocument();
    expect(apiUploadCalls).toBe(0);
  });

  it('CaseEdit Tab 4 enforces publish gate: disabled with no review, blocked when REJECTED, enabled and publishes when APPROVED', async () => {
    // 1. No legal review
    const first = renderAdmin({ initialEntries: [`/cases/${TEST_CASE_ID}/edit?tab=legal`] });
    expect(await screen.findByText(/legal review required/i)).toBeInTheDocument();
    const headerPublishButtons1 = screen.getAllByRole('button', { name: /publish case/i });
    expect(headerPublishButtons1[0]).toBeDisabled();
    first.unmount();

    // 2. REJECTED legal review
    const second = renderAdmin({
      initialEntries: [`/cases/${TEST_CASE_REJECTED_ID}/edit?tab=legal`],
    });
    expect(await screen.findByText(/legal review rejected — publish blocked/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /record new review/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /publish case/i })[0]).toBeDisabled();
    second.unmount();

    // 3. APPROVED legal review -> enabled and publishes
    let publishCalls = 0;
    server.use(
      http.post('/api/v1/admin/cases/:id/publish', ({ request }) => {
        publishCalls += 1;
        expect(request.headers.get('Idempotency-Key')).toBeTruthy();
        return HttpResponse.json({
          id: TEST_CASE_APPROVED_ID,
          slug: 'worldcom-ledger-2002',
          title: 'WorldCom Capitalized Expense Scheme (2002)',
          category: 'financial_crime',
          jurisdiction: 'US',
          eu_origin: false,
          gdpr_verified: false,
          status: 'PUBLISHED',
          official_briefing: 'SEC enforcement complaint and bankruptcy examiner report.',
          genuine_gaps: ['Unrecorded verbal directives remain disputed in civil depositions.'],
          published_legal_review_id: '55555555-5555-4555-8555-555555555555',
          search_sync_pending: false,
          published_at: '2026-03-06T12:05:00Z',
          retracted_at: null,
          retraction_reason: null,
          created_at: '2026-03-03T10:00:00Z',
          updated_at: '2026-03-06T12:05:00Z',
        });
      }),
    );

    const user = userEvent.setup();
    renderAdmin({ initialEntries: [`/cases/${TEST_CASE_APPROVED_ID}/edit?tab=legal`] });

    const publishButtons = await screen.findAllByRole('button', { name: /publish case/i });
    const firstPublishButton = publishButtons[0]!;
    expect(firstPublishButton).toBeEnabled();
    await user.click(firstPublishButton);

    await waitFor(() => {
      expect(publishCalls).toBe(1);
    });
    expect(await screen.findByText(/case published and indexed/i)).toBeInTheDocument();
  });

  it('Idempotency double-submit test: slow upload + double click sends only 1 request with Idempotency-Key', async () => {
    const receivedKeys: string[] = [];
    server.use(
      http.post('/api/v1/admin/cases/:id/evidence', async ({ request }) => {
        const key = request.headers.get('Idempotency-Key');
        if (key) receivedKeys.push(key);
        await delay(250);
        return HttpResponse.json(
          {
            evidence_id: 'aaaa1111-1111-4111-8111-111111111111',
            processing_status: 'PENDING',
            job_published: true,
            sha256_hash: 'c'.repeat(64),
            storage_key: 'cases/1111/evidence/aaaa.pdf',
          },
          { status: 202 },
        );
      }),
    );

    const user = userEvent.setup();
    renderAdmin({ initialEntries: [`/cases/${TEST_CASE_ID}/edit?tab=evidence`] });

    await user.click(await screen.findByRole('button', { name: /add evidence/i }));
    await user.type(screen.getByLabelText(/evidence title/i), 'SEC Filing 10-K');
    await user.type(screen.getByLabelText(/source url/i), 'https://www.sec.gov/Archives/10k.pdf');

    const fileInput = screen.getByLabelText(/evidence file upload/i);
    const pdfFile = new File(['%PDF-1.4 valid'], 'sec-10k.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const uploadBtn = screen.getByRole('button', { name: /upload evidence/i });
    await user.dblClick(uploadBtn);

    await waitFor(() => {
      expect(receivedKeys).toHaveLength(1);
    });
    expect(receivedKeys[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('surfaces exact 409 IDEMPOTENCY_CONFLICT message and retries HTTP 503 with backoff', async () => {
    server.use(
      http.post('/api/v1/admin/cases', () =>
        HttpResponse.json(
          { error: { code: 'IDEMPOTENCY_CONFLICT', message: 'payload mismatch' } },
          { status: 409 },
        ),
      ),
    );

    await expect(
      apiRequest('/admin/cases', {
        method: 'POST',
        body: { slug: 'x' },
        schema: z.object({ id: z.string() }),
      }),
    ).rejects.toThrow(IdempotencyConflictError);

    await expect(
      apiRequest('/admin/cases', {
        method: 'POST',
        body: { slug: 'x' },
        schema: z.object({ id: z.string() }),
      }),
    ).rejects.toThrow(IDEMPOTENCY_CONFLICT_MESSAGE);

    let attempts = 0;
    server.use(
      http.post('/api/v1/admin/retry-test', () => {
        attempts += 1;
        if (attempts < 3) {
          return HttpResponse.json(
            { error: { code: 'SERVICE_UNAVAILABLE', message: 'redis down' } },
            { status: 503 },
          );
        }
        return HttpResponse.json({ ok: true });
      }),
    );

    const res = await apiRequest('/admin/retry-test', {
      method: 'POST',
      body: { ping: true },
      schema: z.object({ ok: z.boolean() }),
      retryDelayBaseMs: 5,
    });
    expect(res.ok).toBe(true);
    expect(attempts).toBe(3);
  });
});
