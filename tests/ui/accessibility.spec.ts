import type { AxeResults } from 'axe-core';
import { passwordResetSubject } from '../api/utils/account-api-client.ts';
import { createUniqueUserData } from '../data/factories.ts';
import { assertTestDataTargetIsSafe } from '../utils/environment.ts';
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
const importDialogSelector = '#import-dialog';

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

    test('register page and its error state have no detectable WCAG violations apart from known defects', async ({
      registerPage,
      makeAxeBuilder,
    }) => {
      await registerPage.goto();
      await expect(registerPage.heading).toBeVisible();

      const formResults = await makeAxeBuilder().analyze();

      expect(withoutKnownDefects(formResults)).toEqual([]);

      await registerPage.submitButton.click();
      await expect(registerPage.getFieldError('Name is required.')).toBeVisible();
      await expect(registerPage.nameInput).toHaveAttribute('aria-invalid', 'true');

      const errorResults = await makeAxeBuilder().analyze();

      expect(withoutKnownDefects(errorResults)).toEqual([]);
    });

    test(
      'forgot and reset password pages, including the invalid-link state, have no detectable WCAG violations apart from known defects',
      { tag: '@test-data' },
      async ({
        baseURL,
        forgotPasswordPage,
        resetPasswordPage,
        accountApi,
        testData,
        makeAxeBuilder,
      }) => {
        assertTestDataTargetIsSafe(baseURL);
        // The user exists only in this test's own workspace, so it needs no clean-up.
        const user = createUniqueUserData(testData.newUser);
        await accountApi.register(user);
        const resetLink = await accountApi.requestPasswordResetLink(user.email);

        await forgotPasswordPage.goto();
        await expect(forgotPasswordPage.heading).toBeVisible();
        expect(withoutKnownDefects(await makeAxeBuilder().analyze())).toEqual([]);

        await forgotPasswordPage.sendButton.click();
        await expect(forgotPasswordPage.errorMessage).toBeVisible();
        expect(withoutKnownDefects(await makeAxeBuilder().analyze())).toEqual([]);

        await resetPasswordPage.goto(resetLink);
        await expect(resetPasswordPage.getGreeting(user.username)).toBeVisible();
        expect(withoutKnownDefects(await makeAxeBuilder().analyze())).toEqual([]);

        await resetPasswordPage.goto('/reset-password.html?token=not-a-real-token');
        await expect(resetPasswordPage.invalidLinkMessage).toBeVisible();
        expect(withoutKnownDefects(await makeAxeBuilder().analyze())).toEqual([]);
      },
    );

    test(
      'inbox with a message open has no detectable WCAG violations apart from known defects',
      { tag: '@test-data' },
      async ({ baseURL, mailPage, accountApi, testData, makeAxeBuilder }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = createUniqueUserData(testData.newUser);
        await accountApi.register(user);
        await accountApi.requestPasswordReset(user.email);

        await mailPage.goto();
        await mailPage.getMessageButton(passwordResetSubject).click();
        await expect(mailPage.getOpenMessageHeading(passwordResetSubject)).toBeVisible();

        const results = await makeAxeBuilder().analyze();

        expect(withoutKnownDefects(results)).toEqual([]);
      },
    );

    test('playground has no detectable WCAG violations apart from known defects', async ({
      playgroundPage,
      makeAxeBuilder,
    }) => {
      await playgroundPage.goto();
      await expect(playgroundPage.heading).toBeVisible();

      const results = await makeAxeBuilder().analyze();

      expect(withoutKnownDefects(results)).toEqual([]);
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

  test('user detail page and the import dialog have no detectable WCAG violations apart from known defects', async ({
    authenticatedUsersPage: usersPage,
    userDetailPage,
    testData,
    makeAxeBuilder,
  }) => {
    await usersPage.importButton.click();
    await expect(usersPage.importDialog).toBeVisible();

    const dialogResults = await makeAxeBuilder().include(importDialogSelector).analyze();

    expect(withoutKnownDefects(dialogResults)).toEqual([]);

    await userDetailPage.goto(testData.deleteProtectedUserId);
    await expect(userDetailPage.getHeading(testData.protectedUserName)).toBeVisible();

    const detailResults = await makeAxeBuilder().analyze();

    expect(withoutKnownDefects(detailResults)).toEqual([]);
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

    test.describe('when signed out', () => {
      test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

      test.fail(
        'register page text has enough colour contrast',
        {
          annotation: {
            type: 'app-defect',
            description:
              'The password-rule checklist and the two-step verification hint (#a1a1aa on #fafafa, about 2.5:1) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
          },
        },
        async ({ registerPage, makeAxeBuilder }) => {
          await registerPage.goto();
          await expect(registerPage.heading).toBeVisible();

          const results = await makeAxeBuilder().withRules([colorContrastRule]).analyze();

          expect(results.violations).toEqual([]);
        },
      );

      test.fail(
        'forgot password error text has enough colour contrast',
        {
          annotation: {
            type: 'app-defect',
            description:
              'The error banner (#dc2626 on #fef2f2, about 4.4:1) is below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast on #forgot-error; the reset and register banners share the style)',
          },
        },
        async ({ forgotPasswordPage, makeAxeBuilder }) => {
          await forgotPasswordPage.goto();
          await forgotPasswordPage.sendButton.click();
          await expect(forgotPasswordPage.errorMessage).toBeVisible();

          const results = await makeAxeBuilder().withRules([colorContrastRule]).analyze();

          expect(results.violations).toEqual([]);
        },
      );

      test.fail(
        'inbox text has enough colour contrast',
        {
          tag: '@test-data',
          annotation: {
            type: 'app-defect',
            description:
              'The message recipient and time, the open message meta line and raw link, and the workspace footer (#a1a1aa on #f4f4f5/#ffffff/#fafafa, about 2.3-2.6:1) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
          },
        },
        async ({ baseURL, mailPage, accountApi, testData, makeAxeBuilder }) => {
          assertTestDataTargetIsSafe(baseURL);
          const user = createUniqueUserData(testData.newUser);
          await accountApi.register(user);
          await accountApi.requestPasswordReset(user.email);
          await mailPage.goto();
          await mailPage.getMessageButton(passwordResetSubject).click();
          await expect(mailPage.getOpenMessageHeading(passwordResetSubject)).toBeVisible();

          const results = await makeAxeBuilder().withRules([colorContrastRule]).analyze();

          expect(results.violations).toEqual([]);
        },
      );

      test.fail(
        'playground text has enough colour contrast',
        {
          annotation: {
            type: 'app-defect',
            description:
              'Section titles, hints, column titles, row labels and code samples (muted #a1a1aa text) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
          },
        },
        async ({ playgroundPage, makeAxeBuilder }) => {
          await playgroundPage.goto();
          await expect(playgroundPage.heading).toBeVisible();

          const results = await makeAxeBuilder().withRules([colorContrastRule]).analyze();

          expect(results.violations).toEqual([]);
        },
      );
    });

    test.fail(
      'import dialog text has enough colour contrast',
      {
        annotation: {
          type: 'app-defect',
          description:
            'The chosen-file name and the column help (#import-file-name, .import-help, muted text) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
        },
      },
      async ({ authenticatedUsersPage: usersPage, makeAxeBuilder }) => {
        await usersPage.importButton.click();
        await expect(usersPage.importDialog).toBeVisible();

        const results = await makeAxeBuilder()
          .include(importDialogSelector)
          .withRules([colorContrastRule])
          .analyze();

        expect(results.violations).toEqual([]);
      },
    );

    test.fail(
      'user detail page text has enough colour contrast',
      {
        annotation: {
          type: 'app-defect',
          description:
            'The avatars, the Account and Profile section titles and the workspace footer (muted text) are below the 4.5:1 WCAG 1.4.3 minimum (axe color-contrast)',
        },
      },
      async ({ authenticatedUsersPage: _, userDetailPage, testData, makeAxeBuilder }) => {
        await userDetailPage.goto(testData.deleteProtectedUserId);
        await expect(userDetailPage.getHeading(testData.protectedUserName)).toBeVisible();

        const results = await makeAxeBuilder().withRules([colorContrastRule]).analyze();

        expect(results.violations).toEqual([]);
      },
    );
  });
});
