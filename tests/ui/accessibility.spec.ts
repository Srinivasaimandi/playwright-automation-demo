import type { AxeResults } from 'axe-core';
import { expect, signedOutState, test } from './fixtures.ts';

/**
 * The axe rule for a known app defect, tracked by its own `test.fail` below. The other scans
 * check every remaining rule, so a new violation of any other kind still fails them.
 */
const colorContrastRule = 'color-contrast';

/** Violations other than the colour-contrast defect tracked under known app defects. */
function withoutKnownDefects(results: AxeResults) {
  return results.violations.filter((violation) => violation.id !== colorContrastRule);
}

/** A native <dialog> has no role attribute to select, so axe scopes it by the element id. */
const userDialogSelector = '#user-dialog';

/** Automated WCAG 2.1 A/AA scans of each screen and dialog. */
test.describe('Accessibility', { tag: '@a11y' }, () => {
  test.describe('when signed out', () => {
    // The sign-in page sends a signed-in browser straight to the users page.
    test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

    test('login page has no detectable WCAG violations', async ({ loginPage, makeAxeBuilder }) => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();

      const results = await makeAxeBuilder().analyze();

      expect(results.violations).toEqual([]);
    });
  });

  test('users page has no detectable WCAG violations apart from known defects', async ({
    authenticatedUsersPage: usersPage,
    makeAxeBuilder,
    testData,
  }) => {
    await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();

    const results = await makeAxeBuilder().analyze();

    expect(withoutKnownDefects(results)).toEqual([]);
  });

  test('add-user dialog has no detectable WCAG violations apart from known defects', async ({
    authenticatedUsersPage: usersPage,
    makeAxeBuilder,
  }) => {
    await usersPage.openAddUserDialog();
    await expect(usersPage.addUserDialog).toBeVisible();

    const results = await makeAxeBuilder().include(userDialogSelector).analyze();

    expect(withoutKnownDefects(results)).toEqual([]);
  });

  /** Expected behaviour the app does not implement yet; each test passes once its defect is fixed. */
  test.describe('known app defects', () => {
    test.fail(
      'users page text has enough colour contrast',
      {
        annotation: {
          type: 'app-defect',
          description:
            'Muted text (#a1a1aa on #f4f4f5, about 2.3:1) and the coloured role badges (e.g. #238b4b on #e2f8eb, about 3.9:1) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
        },
      },
      async ({ authenticatedUsersPage: usersPage, makeAxeBuilder, testData }) => {
        await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();

        const results = await makeAxeBuilder().withRules([colorContrastRule]).analyze();

        expect(results.violations).toEqual([]);
      },
    );

    test.fail(
      'add-user dialog text has enough colour contrast',
      {
        annotation: {
          type: 'app-defect',
          description:
            'The "optional" field labels and hints (#aaaab2 on #ffffff, about 2.3:1) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
        },
      },
      async ({ authenticatedUsersPage: usersPage, makeAxeBuilder }) => {
        await usersPage.openAddUserDialog();
        await expect(usersPage.addUserDialog).toBeVisible();

        const results = await makeAxeBuilder()
          .include(userDialogSelector)
          .withRules([colorContrastRule])
          .analyze();

        expect(results.violations).toEqual([]);
      },
    );
  });
});
