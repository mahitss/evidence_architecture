import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import axe from 'axe-core';
import { TEST_CASE_APPROVED_ID } from './mswHandlers';
import { renderAdmin } from './renderAdmin';

async function expectZeroAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute CSS color contrast layout accurately
      'color-contrast': { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

describe('Accessibility (axe-core — 0 violations across all primary admin screens)', () => {
  it('Login has 0 axe violations', async () => {
    const { container } = renderAdmin({ initialEntries: ['/login'], session: null });
    await screen.findByRole('button', { name: /sign in/i });
    await expectZeroAxeViolations(container);
  });

  it('Dashboard has 0 axe violations', async () => {
    const { container } = renderAdmin({ initialEntries: ['/'] });
    await screen.findByRole('heading', { name: /editorial dashboard/i });
    await expectZeroAxeViolations(container);
  });

  it('CaseEdit Tab 1 (Basics) has 0 axe violations', async () => {
    const { container } = renderAdmin({
      initialEntries: [`/cases/${TEST_CASE_APPROVED_ID}/edit?tab=basics`],
    });
    await screen.findByRole('heading', { name: /case basics/i });
    await expectZeroAxeViolations(container);
  });

  it('CaseEdit Tab 2 (Evidence) has 0 axe violations', async () => {
    const { container } = renderAdmin({
      initialEntries: [`/cases/${TEST_CASE_APPROVED_ID}/edit?tab=evidence`],
    });
    await screen.findByRole('heading', { name: /evidence repository/i });
    await expectZeroAxeViolations(container);
  });

  it('CaseEdit Tab 3 (Timeline) has 0 axe violations', async () => {
    const { container } = renderAdmin({
      initialEntries: [`/cases/${TEST_CASE_APPROVED_ID}/edit?tab=timeline`],
    });
    await screen.findByRole('heading', { name: /chronological timeline/i });
    await expectZeroAxeViolations(container);
  });

  it('CaseEdit Tab 4 (Legal Review & Publish) has 0 axe violations', async () => {
    const { container } = renderAdmin({
      initialEntries: [`/cases/${TEST_CASE_APPROVED_ID}/edit?tab=legal`],
    });
    await screen.findByRole('heading', { name: /legal review sign-off/i });
    await expectZeroAxeViolations(container);
  });

  it('CaseEdit Tab 5 (Preview) has 0 axe violations', async () => {
    const { container } = renderAdmin({
      initialEntries: [`/cases/${TEST_CASE_APPROVED_ID}/edit?tab=preview`],
    });
    await screen.findByRole('heading', { name: /attached sources/i });
    await expectZeroAxeViolations(container);
  });

  it('CorrectionsList has 0 axe violations', async () => {
    const { container } = renderAdmin({ initialEntries: ['/corrections'] });
    await screen.findByRole('heading', { name: /reader corrections queue/i });
    await expectZeroAxeViolations(container);
  });
});
