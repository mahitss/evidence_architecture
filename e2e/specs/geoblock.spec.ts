import { expect, test } from '@playwright/test';

const READER_URL = process.env.E2E_READER_URL ?? 'http://127.0.0.1:4173';

test.describe('EU/EEA Geoblock enforcement (ADR-008)', () => {
  test('redirects mobile-web to /geoblocked when real backend receives CF-IPCountry=DE', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      extraHTTPHeaders: {
        'CF-IPCountry': 'DE',
      },
    });

    try {
      const page = await context.newPage();
      await page.goto(`${READER_URL}/`);

      await expect(page).toHaveURL(/\/geoblocked$/);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Not available in your region' }),
      ).toBeVisible();
      await expect(page.getByText(/HTTP 451/i)).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
