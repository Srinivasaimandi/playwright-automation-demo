import { test } from './fixtures.ts';

/**
 * Seed test for the Playwright planner and generator agents: it runs before they explore the app,
 * in the chromium project with the framework's UI fixtures, so they start from a signed-in page.
 */
test.describe('Seed', () => {
  test('seed', async ({ page }) => {
    await page.goto('/');
  });
});
