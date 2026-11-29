import { expect, test } from '@playwright/test';

const READER_URL = process.env.E2E_READER_URL ?? 'http://127.0.0.1:4173';

test.describe('Public reader browsing against real backend', () => {
  test('browses published cases list, opens case detail, verifies tier badges and mandatory source panel', async ({
    page,
  }) => {
    await page.goto(`${READER_URL}/`);

    await expect(page.getByRole('heading', { level: 1, name: 'Published Case Files' })).toBeVisible();

    // Seed case test-case-001 was published via real admin API during CI setup
    const seedCard = page.getByRole('link', { name: /Test Case — Placeholder/i });
    await expect(seedCard).toBeVisible();
    await seedCard.click();

    await expect(page).toHaveURL(/\/case\/test-case-001$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Test Case — Placeholder' }),
    ).toBeVisible();
    await expect(page.getByText('Genuine gaps — what we could not verify')).toBeVisible();

    // Verify verification tier badges render on evidence items
    await expect(page.getByText(/Tier 1/i).first()).toBeVisible();
    await expect(page.getByText(/Tier 2/i).first()).toBeVisible();
    await expect(page.getByText('Federal Criminal Indictment (Placeholder)')).toBeVisible();

    // Open first evidence exhibit and verify mandatory non-collapsible source panel & SHA-256 checksum
    await page.getByRole('link', { name: /View/i }).first().click();
    await expect(page).toHaveURL(/\/evidence\/[0-9a-f-]+$/);

    const sourcePanel = page.getByTestId('mandatory-source-panel');
    await expect(sourcePanel).toBeVisible();
    await expect(sourcePanel).toContainText('Source & Licensing Record');
    await expect(sourcePanel).toContainText('PUBLIC DOMAIN');
    await expect(sourcePanel).toContainText('Tier 1');

    const checksum = page.getByTestId('evidence-sha256');
    await expect(checksum).toBeVisible();
    await expect(checksum).toContainText(/[a-f0-9]{64}/);
  });
});
