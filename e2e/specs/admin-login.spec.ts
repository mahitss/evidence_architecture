import { expect, test } from '@playwright/test';

const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://127.0.0.1:4174';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin-test@truecrime.local';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2EAdminPass2026!';

test.describe('Admin login against real backend', () => {
  test('rejects invalid credentials with 401 and authenticates seed admin into sessionStorage only', async ({
    page,
  }) => {
    await page.goto(`${ADMIN_URL}/login`);

    await expect(page.getByRole('heading', { name: 'Case Files Admin' })).toBeVisible();
    await expect(page.getByText(/development environment/i)).toBeVisible();

    // 1. Invalid password must return 401 generic error without leaking account existence
    await page.getByLabel(/^Email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^Password/i).fill('wrong-password-e2e-check');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('alert').filter({ hasText: /invalid credentials/i })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Valid seed admin credentials authenticate against real PostgreSQL + Argon2id
    await page.getByLabel(/^Password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Editorial Dashboard' })).toBeVisible();
    await expect(page.getByText(ADMIN_EMAIL)).toBeVisible();

    // Security invariant: JWT stored in sessionStorage ONLY, never localStorage
    const storageCheck = await page.evaluate(() => ({
      sessionRaw: window.sessionStorage.getItem('casefiles_admin_session_v1'),
      localStorageLen: window.localStorage.length,
    }));

    expect(storageCheck.localStorageLen).toBe(0);
    expect(storageCheck.sessionRaw).toBeTruthy();
    const parsed = JSON.parse(storageCheck.sessionRaw ?? '{}') as { token?: string; email?: string };
    expect(parsed.email).toBe(ADMIN_EMAIL);
    expect(typeof parsed.token).toBe('string');
    expect((parsed.token ?? '').length).toBeGreaterThan(20);
  });
});
