import { expect, test } from '@playwright/test';

const READER_URL = process.env.E2E_READER_URL ?? 'http://127.0.0.1:4173';
const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://127.0.0.1:4174';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin-test@truecrime.local';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2EAdminPass2026!';

test.describe('Reader-to-Admin corrections round-trip against real backend', () => {
  test('submits correction from mobile-web and verifies it appears in admin-web corrections queue', async ({
    page,
  }) => {
    const marker = `E2E-CORR-${Date.now().toString(36)}`;
    const description = `${marker}: Federal docket page 4 lists incorrect exhibit date for ECF No. 1; please review primary record.`;

    // 1. Submit anonymous correction from mobile-web reader
    await page.goto(`${READER_URL}/correction?case=test-case-001`);
    await expect(page.getByRole('heading', { level: 1, name: 'Report a Correction' })).toBeVisible();

    await page.getByLabel(/^Correction details/i).fill(description);
    await page.getByLabel(/^Contact email/i).fill('e2e-factchecker@example.org');
    await page.getByRole('button', { name: 'Submit correction' }).click();

    await expect(
      page.getByRole('heading', { level: 1, name: /Thank you — correction recorded/i }),
    ).toBeVisible();
    await expect(page.getByTestId('correction-id')).not.toBeEmpty();

    // 2. Log into admin-web and verify the submitted correction appears in the real queue
    await page.goto(`${ADMIN_URL}/login`);
    await page.getByLabel(/^Email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^Password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Editorial Dashboard' })).toBeVisible();

    await page.goto(`${ADMIN_URL}/corrections`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Reader Corrections Queue' }),
    ).toBeVisible();
    await expect(page.getByText(marker)).toBeVisible();
  });
});
