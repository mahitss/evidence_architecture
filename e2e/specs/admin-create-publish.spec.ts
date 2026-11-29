import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_URL = process.env.E2E_ADMIN_URL ?? 'http://127.0.0.1:4174';
const READER_URL = process.env.E2E_READER_URL ?? 'http://127.0.0.1:4173';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin-test@truecrime.local';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2EAdminPass2026!';
const DIGITAL_PDF_FIXTURE = path.resolve(
  __dirname,
  '../../processor-rust/tests/fixtures/digital-text.pdf',
);

test.describe('Full authoring-to-reader publish pipeline against real backend + processor', () => {
  test('login -> create case -> upload real PDF -> Rust extraction COMPLETED -> legal review -> publish -> verify in mobile-web reader', async ({
    page,
  }) => {
    const suffix = Date.now().toString(36);
    const caseTitle = `E2E Federal Wire Dossier ${suffix}`;
    const expectedSlug = `e2e-federal-wire-dossier-${suffix}`;
    const evidenceTitle = `DOJ Digital Indictment Exhibit ${suffix}`;

    // 1. Login via real admin-web UI
    await page.goto(`${ADMIN_URL}/login`);
    await page.getByLabel(/^Email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^Password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Editorial Dashboard' })).toBeVisible();

    // 2. Create a new draft case
    await page.goto(`${ADMIN_URL}/cases/new`);
    await page.getByLabel(/^Title/i).fill(caseTitle);
    await expect(page.getByLabel(/^Slug/i)).toHaveValue(expectedSlug);
    await page.getByLabel(/^Category/i).selectOption('financial_crime');
    await page.getByLabel(/^Jurisdiction/i).fill('US-SDNY');
    await page
      .getByLabel(/^Summary \/ Official Briefing/i)
      .fill(
        'End-to-end verified federal public-record dossier grounded in S.D.N.Y. indictment PDF extraction.',
      );
    await page.getByRole('button', { name: 'Create Draft Case' }).click();

    await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+\/edit/);
    await expect(page.getByRole('heading', { name: caseTitle })).toBeVisible();

    // 3. Tab 2: Upload real PDF fixture and wait for real processor-rust worker to mark COMPLETED
    await page.getByRole('tab', { name: /^Evidence/i }).click();
    await page.getByRole('button', { name: 'Add evidence' }).click();

    const uploadDialog = page.getByRole('dialog');
    await expect(uploadDialog).toBeVisible();

    await uploadDialog.getByLabel('Evidence file upload').setInputFiles(DIGITAL_PDF_FIXTURE);
    await uploadDialog.getByLabel(/^Evidence Title/i).fill(evidenceTitle);
    await uploadDialog
      .getByLabel(/^Description \/ Source Citation/i)
      .fill('U.S. v. E2E Wire Ledger, S.D.N.Y. Docket 26-cr-00991, ECF No. 1');
    await uploadDialog.getByLabel(/^Source Type/i).selectOption('gov_primary_record');
    await uploadDialog.getByLabel(/^License Status/i).selectOption('PUBLIC_DOMAIN');
    await uploadDialog.getByLabel(/^Verification Tier/i).selectOption('1');
    await uploadDialog
      .getByLabel(/^Source URL/i)
      .fill('https://www.justice.gov/usao-sdny/e2e-wire-indictment');
    await uploadDialog.getByLabel(/^Issuing Authority/i).fill('U.S. District Court S.D.N.Y.');
    await uploadDialog
      .getByLabel(/^License Basis Note/i)
      .fill('17 U.S.C. § 105 federal government work');

    await uploadDialog.getByRole('button', { name: 'Upload Evidence' }).click();
    await expect(uploadDialog).toBeHidden();

    // Wait for ProcessingStatusPoller (3s interval) to reflect real Rust extraction -> COMPLETED
    await expect(page.getByText(evidenceTitle)).toBeVisible();
    await expect(page.getByText('COMPLETED')).toBeVisible({ timeout: 35_000 });

    // 4. Tab 3: Add at least 1 timeline milestone to satisfy PublishGate preconditions
    await page.getByRole('tab', { name: /^Timeline/i }).click();
    await page.getByLabel(/^Event Date/i).fill('2024-02-01');
    await page.getByLabel(/^Event Title/i).fill('Federal Indictment Unsealed');
    await page
      .getByLabel(/^Event Description/i)
      .fill('Indictment entered on public S.D.N.Y. docket.');
    await page.getByRole('button', { name: 'Add timeline event' }).click();
    await expect(page.getByText('Federal Indictment Unsealed')).toBeVisible();

    // 5. Tab 4: Save Genuine Gaps disclosure, record APPROVED legal review (all 5 checks), and Publish
    await page.getByRole('tab', { name: /Legal Review & Publish/i }).click();
    await page
      .getByLabel(/^Genuine Gaps Disclosure/i)
      .fill('Grand jury witness transcripts remain sealed under Fed. R. Crim. P. 6(e).');
    await page.getByRole('button', { name: 'Save genuine gaps note' }).click();

    await page.getByRole('button', { name: 'Record legal review' }).click();
    const reviewDialog = page.getByRole('dialog');
    await expect(reviewDialog).toBeVisible();

    await reviewDialog.getByLabel(/^External Counsel Reference/i).fill(`E2E-COUNSEL-${suffix}`);
    const checkboxes = reviewDialog.getByRole('checkbox');
    const checkboxCount = await checkboxes.count();
    expect(checkboxCount).toBe(5);
    for (let i = 0; i < checkboxCount; i += 1) {
      await checkboxes.nth(i).check();
    }
    await reviewDialog
      .getByLabel(/^Counsel Review Notes/i)
      .fill('All primary federal filings verified public domain; prohibited checklist passed.');
    await reviewDialog.getByRole('button', { name: 'Record APPROVED Review' }).click();
    await expect(reviewDialog).toBeHidden();

    await expect(page.getByText(/Legal review APPROVED/i)).toBeVisible();

    const publishBtn = page.getByRole('button', { name: 'Publish case' }).first();
    await expect(publishBtn).toBeEnabled();
    await publishBtn.click();

    await expect(page.getByText('This dossier is live in the public reader.')).toBeVisible();

    // 6. Verify the published case and extracted evidence in the real mobile-web reader
    await page.goto(`${READER_URL}/case/${expectedSlug}`);
    await expect(page.getByRole('heading', { level: 1, name: caseTitle })).toBeVisible();
    await expect(page.getByText(evidenceTitle)).toBeVisible();
    await expect(page.getByText(/Tier 1/i).first()).toBeVisible();

    // Open the evidence detail page and confirm mandatory non-collapsible source panel renders
    await page.getByRole('link', { name: /View/i }).first().click();
    const sourcePanel = page.getByTestId('mandatory-source-panel');
    await expect(sourcePanel).toBeVisible();
    await expect(sourcePanel).toContainText('Source & Licensing Record');
    await expect(sourcePanel).toContainText('https://www.justice.gov/usao-sdny/e2e-wire-indictment');
  });
});
