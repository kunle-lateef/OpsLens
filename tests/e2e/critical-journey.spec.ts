import path from 'node:path';
import { test, expect } from '@playwright/test';

// The master spec's Section 68 critical journey: sign up -> workspace ->
// upload -> map -> review -> import -> Morning Brief -> issue -> evidence ->
// recommendation -> AI Assistant -> feedback. Needs a real, migrated
// DATABASE_URL, a BLOB_READ_WRITE_TOKEN and a real ANTHROPIC_API_KEY — the
// ingestion workflow and every AI pipeline stage run for real, including
// genuinely billed Claude calls, and it leaves a new workspace behind, so
// use a throwaway database. Skips itself (doesn't fail) without all three,
// matching the same pattern lib/ai/evaluation.test.ts uses for the same reason.
//
// This file has not been executed against a live app in this environment
// (no real database or API key were available) — the flow was written by
// reading the actual page/component source (see app/(dashboard)/data/
// [importId]/page.tsx, app/(dashboard)/issues/[issueId]/page.tsx,
// components/assistant/AskView.tsx) rather than by observing a
// running app, so treat a selector mismatch on first real run as expected,
// not as a sign the underlying feature is broken.
const hasDatabase =
  Boolean(process.env.DATABASE_URL) &&
  !process.env.DATABASE_URL?.includes('user:pass@localhost');
const hasAnthropicKey =
  Boolean(process.env.ANTHROPIC_API_KEY) &&
  !process.env.ANTHROPIC_API_KEY?.includes('placeholder');
const hasBlobToken =
  Boolean(process.env.BLOB_READ_WRITE_TOKEN) &&
  !process.env.BLOB_READ_WRITE_TOKEN?.includes('placeholder');

test.describe('critical journey', () => {
  test.skip(
    !hasDatabase || !hasAnthropicKey || !hasBlobToken,
    'Requires a real, migrated DATABASE_URL, a BLOB_READ_WRITE_TOKEN and a real ANTHROPIC_API_KEY — not available in this environment.',
  );

  test('sign up, import data, review an issue, and ask the AI Assistant', async ({
    page,
  }) => {
    // The waits below add up to well past Playwright's 30-second default.
    test.setTimeout(360_000);
    const unique = Date.now();

    // 1. Sign up -> workspace created
    await page.goto('/signup');
    await page.getByLabel('Company name').fill(`E2E Test Co ${unique}`);
    await page.getByLabel('Your name').fill('E2E Tester');
    await page.getByLabel('Work email').fill(`e2e-${unique}@example.com`);
    await page.getByLabel('Password').fill('correct horse battery staple');
    await page.getByRole('button', { name: /create workspace/i }).click();

    await page.waitForURL('/overview', { timeout: 30_000 });

    // 2. Upload a CSV — "Upload a file" opens step 1, which has the picker.
    await page.goto('/data');
    await page.getByRole('link', { name: 'Upload a file' }).first().click();
    await page.waitForURL('/data/new');
    const fileInputPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose a file' }).click();
    const fileChooser = await fileInputPromise;
    await fileChooser.setFiles(path.join(__dirname, 'fixtures', 'orders.csv'));

    // The upload + workflow start redirects to /data/[importId] once
    // createDataImport() returns.
    await page.waitForURL(/\/data\/(?!new$)[^/]+$/, { timeout: 30_000 });

    // 3. Map columns — StatusPoller (components/data/StatusPoller.tsx)
    // refreshes the page as the workflow advances; wait for MappingPending.
    // Any column OpsLens is unsure of needs a Confirm before continuing.
    await expect(
      page.getByRole('heading', { name: 'Check where each column goes' }),
    ).toBeVisible({ timeout: 60_000 });
    const confirmColumn = page.getByRole('button', {
      name: 'Confirm',
      exact: true,
    });
    for (let left = await confirmColumn.count(); left > 0; left -= 1) {
      await confirmColumn.first().click();
      await expect(confirmColumn).toHaveCount(left - 1);
    }
    await page.getByRole('button', { name: 'Continue to review' }).click();

    // 4. Review — nothing is saved until Import is pressed here.
    await expect(
      page.getByRole('heading', { name: /^Ready to import \d+ rows?$/ }),
    ).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: /^Import \d+ rows?$/ }).click();
    await expect(
      page.getByText(/^(Completed|Completed with some rows rejected)$/),
    ).toBeVisible({ timeout: 120_000 });

    // 5. Morning Brief (Overview) — a Health Score renders (possibly still
    // an insufficient-data state on this little a fixture; the assertion is
    // just that the section renders without erroring).
    await page.goto('/overview');
    await expect(
      page.getByRole('heading', { name: 'Operational health' }),
    ).toBeVisible();

    // 6. Issues Feed + Issue Detail — best-effort: whether this fixture's
    // volume is enough for the AI pipeline to actually detect and raise an
    // Issue is not guaranteed (real model judgment, not a fixed threshold
    // this test controls). If one exists, drill into the full trust-model
    // surface; if not, that's a fixture-sizing question for whoever runs
    // this for real, not a failure of this test to write correctly.
    await page.goto('/issues');
    // On a wide screen a click only opens the preview pane, so follow the
    // row's address to the full page.
    await expect(
      page.getByRole('heading', { level: 1, includeHidden: true }).first(),
    ).toBeAttached();
    const issueHref = await page
      .locator('ol a[href^="/issues/"]')
      .evaluateAll((links) => links[0]?.getAttribute('href') ?? null);
    if (issueHref) {
      await page.goto(issueHref);
      for (const name of ['Evidence', 'Likely cause', 'Decision']) {
        await expect(
          page.getByRole('heading', { name, exact: true }),
        ).toBeVisible();
      }

      const accept = page.getByRole('button', { name: 'Accept', exact: true });
      if ((await accept.count()) > 0) {
        await accept.first().click();
        // A human decision is never silently overwritten — the buttons give
        // way to the recorded decision, which says so.
        await expect(
          page.getByText('Can’t be changed by a later analysis').first(),
        ).toBeVisible({ timeout: 20_000 });
      }
    } else {
      test.info().annotations.push({
        type: 'not covered',
        description:
          'No issue was raised, so issue and decision steps did not run.',
      });
    }

    // 7. AI Assistant — ask a grounded question, then leave feedback.
    await page.goto('/assistant');
    await page
      .getByLabel('Your question')
      .fill('What are the most important operational problems right now?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    // Any answer kind is acceptable here; what matters is that a validated
    // answer renders and can take feedback.
    const helpful = page.getByRole('button', { name: 'Helpful', exact: true });
    await expect(helpful).toBeVisible({ timeout: 60_000 });
    await helpful.click();
    await expect(helpful).toHaveAttribute('aria-pressed', 'true', {
      timeout: 20_000,
    });
  });
});
