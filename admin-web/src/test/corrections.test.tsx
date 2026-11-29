import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { mockCorrections, server, TEST_CASE_ID, TEST_CORRECTION_ID } from './mswHandlers';
import { renderAdmin } from './renderAdmin';

describe('CorrectionsList workflow', () => {
  it('displays corrections, opens detail drawer with case link, and resolves with Idempotency-Key', async () => {
    let capturedKey: string | null = null;
    let capturedBody: { status: string; notes: string } | null = null;

    server.use(
      http.put('/api/v1/admin/corrections/:id', async ({ request }) => {
        capturedKey = request.headers.get('Idempotency-Key');
        capturedBody = (await request.json()) as { status: string; notes: string };
        return HttpResponse.json({
          ...mockCorrections[0],
          id: TEST_CORRECTION_ID,
          status: 'RESOLVED_UPDATED',
          resolution_note: capturedBody.notes,
        });
      }),
    );

    const user = userEvent.setup();
    renderAdmin({ initialEntries: ['/corrections'] });

    expect(await screen.findByText(/enron-accounting-2001/i)).toBeInTheDocument();
    expect(screen.getByText(/COR-2026-0001/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /review/i }));

    expect(await screen.findByText(/archivist@example\.org/i)).toBeInTheDocument();
    const editLink = screen.getByRole('link', { name: /open case editor/i });
    expect(editLink).toHaveAttribute('href', `/cases/${TEST_CASE_ID}/edit`);

    await user.type(
      screen.getByLabelText(/resolution \/ dismissal notes/i),
      'Verified against PACER docket and corrected citation.',
    );
    await user.click(screen.getByRole('button', { name: /^resolve$/i }));

    await waitFor(() => {
      expect(capturedKey).toBeTruthy();
      expect(capturedBody).toEqual({
        status: 'RESOLVED',
        notes: 'Verified against PACER docket and corrected citation.',
      });
    });
  });
});
