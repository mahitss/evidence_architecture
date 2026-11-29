import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from './mswHandlers';
import { makeValidSession, renderAdmin } from './renderAdmin';

describe('AuthGuard & Login flow', () => {
  it('redirects unauthenticated users from protected routes to /login', async () => {
    renderAdmin({ initialEntries: ['/cases'], session: null });

    expect(await screen.findByRole('heading', { name: /case files admin/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    // HTTP dev warning banner rendered on non-HTTPS jsdom URL
    expect(
      screen.getByText(/this is a development environment — do not enter real credentials/i),
    ).toBeInTheDocument();
  });

  it('logs in successfully, persists JWT in sessionStorage ONLY (never localStorage), and redirects to dashboard', async () => {
    const user = userEvent.setup();
    renderAdmin({ initialEntries: ['/login'], session: null });

    await user.type(screen.getByLabelText(/email/i), 'admin@casefiles.local');
    await user.type(screen.getByLabelText(/password/i), 'CorrectPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('heading', { name: /editorial dashboard/i })).toBeInTheDocument();
    expect(window.sessionStorage.getItem('casefiles_admin_session_v1')).toContain(
      'jwt-test-token-valid',
    );
    expect(window.localStorage.length).toBe(0);
  });

  it('shows generic "invalid credentials" on HTTP 401', async () => {
    const user = userEvent.setup();
    renderAdmin({ initialEntries: ['/login'], session: null });

    await user.type(screen.getByLabelText(/email/i), 'admin@casefiles.local');
    await user.type(screen.getByLabelText(/password/i), 'wrong-password');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    const errAlert = await screen.findByText(/invalid credentials/i);
    expect(errAlert).toBeInTheDocument();
    expect(errAlert.closest('[role="alert"]')).toBeTruthy();
  });

  it('displays countdown timer and disables submit on HTTP 429', async () => {
    server.use(
      http.post('/api/v1/admin/login', () =>
        HttpResponse.json(
          { error: { code: 'RATE_LIMITED', message: 'too many login attempts' } },
          { status: 429, headers: { 'Retry-After': '45' } },
        ),
      ),
    );

    const user = userEvent.setup();
    renderAdmin({ initialEntries: ['/login'], session: null });

    await user.type(screen.getByLabelText(/email/i), 'admin@casefiles.local');
    await user.type(screen.getByLabelText(/password/i), 'CorrectPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    const rateAlert = await screen.findByText(/retry available in \d+s/i);
    expect(rateAlert).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /locked \(\d+s\)/i })).toBeDisabled();
  });

  it('redirects to /login with session-expired message when an authenticated request returns 401', async () => {
    server.use(
      http.get('/api/v1/admin/cases', () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHORIZED', message: 'token expired' } },
          { status: 401 },
        ),
      ),
    );

    renderAdmin({ initialEntries: ['/cases'], session: makeValidSession() });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/your session expired/i)).toBeInTheDocument();
    expect(window.sessionStorage.getItem('casefiles_admin_session_v1')).toBeNull();
  });

  it('shows session expiry warning banner when token expires in under 5 minutes', async () => {
    renderAdmin({ initialEntries: ['/'], session: makeValidSession(180) });

    expect(await screen.findByRole('status')).toHaveTextContent(/expires in/i);
    expect(screen.getByRole('button', { name: /refresh session/i })).toBeInTheDocument();
  });
});
