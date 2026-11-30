import { expect, signedOutState, test } from './fixtures.ts';
import { createWrongCode } from '../data/factories.ts';
import { getLoginCredentials } from '../utils/environment.ts';

/** How the sign-in page shows an email address it sent a code to: "jane@x.test" -> "j***@x.test". */
function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}

/** Login form, validation, and successful authentication scenarios. */
test.describe('Login flow', { tag: '@login' }, () => {
  // The sign-in page sends a signed-in browser straight to the users page, so start signed out.
  test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test(
    'shows the login form with accessible fields and an enabled submit button',
    {
      tag: '@smoke',
    },
    async ({ loginPage }) => {
      await loginPage.goto();

      await expect(loginPage.heading).toBeVisible();
      await expect(loginPage.usernameInput).toBeVisible();
      await expect(loginPage.passwordInput).toBeVisible();
      await expect(loginPage.submitButton).toBeEnabled();
    },
  );

  test(
    'requires username and password before submitting',
    {
      tag: '@validation',
    },
    async ({ loginPage }) => {
      await loginPage.goto();

      await loginPage.submitButton.click();
      await expect(loginPage.usernameInput).toBeFocused();
      await expect(loginPage.errorMessage).toHaveText('Enter your username and password.');

      await loginPage.usernameInput.fill('sample-user');
      await loginPage.submitButton.click();
      await expect(loginPage.passwordInput).toBeFocused();
      await expect(loginPage.heading).toBeVisible();
    },
  );

  test(
    'logs in with valid credentials and opens the users list',
    {
      tag: '@auth',
    },
    async ({ page, loginPage, usersPage }) => {
      const credentials = getLoginCredentials();

      if (!credentials) {
        test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this authenticated test');
        return;
      }

      await loginPage.goto();
      await loginPage.login(credentials.username, credentials.password);

      await expect(page).toHaveURL(/\/usersPage\.html$/);
      await expect(usersPage.heading).toBeVisible();
      await expect(usersPage.logoutButton).toBeVisible();
    },
  );

  test.describe('failed sign-in', () => {
    test(
      'rejects an unknown username and selects the password to retype',
      { tag: '@validation' },
      async ({ page, loginPage, testData }) => {
        await loginPage.goto();
        await loginPage.login(testData.signIn.unknownUsername, testData.signIn.wrongPassword);

        await expect(loginPage.errorMessage).toHaveText('Incorrect username or password.');
        await expect(loginPage.heading).toBeVisible();
        await expect(page).not.toHaveURL(/\/usersPage\.html$/);
        await expect(loginPage.passwordInput).toBeFocused();
        expect(await loginPage.selectedPasswordText()).toBe(testData.signIn.wrongPassword);
      },
    );

    test(
      'rejects a wrong password for an existing user',
      { tag: ['@validation', '@auth'] },
      async ({ page, loginPage, testData }) => {
        const credentials = getLoginCredentials();
        if (!credentials) {
          test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this test');
          return;
        }

        await loginPage.goto();
        await loginPage.login(credentials.username, testData.signIn.wrongPassword);

        await expect(loginPage.errorMessage).toHaveText('Incorrect username or password.');
        await expect(page).not.toHaveURL(/\/usersPage\.html$/);
        await expect(loginPage.usernameInput).toHaveValue(credentials.username);
      },
    );

    test(
      'marks only the missing password as invalid',
      { tag: '@validation' },
      async ({ loginPage, testData }) => {
        await loginPage.goto();

        await loginPage.usernameInput.fill(testData.signIn.unknownUsername);
        await loginPage.submitButton.click();

        await expect(loginPage.errorMessage).toHaveText('Enter your username and password.');
        await expect(loginPage.passwordInput).toHaveAttribute('aria-invalid', 'true');
        await expect(loginPage.usernameInput).not.toHaveAttribute('aria-invalid');
        await expect(loginPage.passwordInput).toBeFocused();
      },
    );

    test(
      'marks only the missing username as invalid',
      { tag: '@validation' },
      async ({ loginPage, testData }) => {
        await loginPage.goto();

        await loginPage.passwordInput.fill(testData.signIn.wrongPassword);
        await loginPage.submitButton.click();

        await expect(loginPage.errorMessage).toHaveText('Enter your username and password.');
        await expect(loginPage.usernameInput).toHaveAttribute('aria-invalid', 'true');
        await expect(loginPage.passwordInput).not.toHaveAttribute('aria-invalid');
        await expect(loginPage.usernameInput).toBeFocused();
      },
    );

    test(
      'treats a username of only spaces as missing',
      { tag: '@validation' },
      async ({ loginPage, testData }) => {
        await loginPage.goto();
        await loginPage.login('   ', testData.signIn.wrongPassword);

        await expect(loginPage.errorMessage).toHaveText('Enter your username and password.');
        await expect(loginPage.usernameInput).toHaveAttribute('aria-invalid', 'true');
        await expect(loginPage.usernameInput).toBeFocused();
      },
    );

    test(
      'clears the invalid markers when the form is submitted again',
      { tag: '@validation' },
      async ({ loginPage, testData }) => {
        await loginPage.goto();
        await loginPage.submitButton.click();
        await expect(loginPage.usernameInput).toHaveAttribute('aria-invalid', 'true');
        await expect(loginPage.passwordInput).toHaveAttribute('aria-invalid', 'true');

        await loginPage.login(testData.signIn.unknownUsername, testData.signIn.wrongPassword);

        await expect(loginPage.errorMessage).toHaveText('Incorrect username or password.');
        await expect(loginPage.usernameInput).not.toHaveAttribute('aria-invalid');
        await expect(loginPage.passwordInput).not.toHaveAttribute('aria-invalid');
      },
    );

    test(
      'ignores spaces around the username',
      { tag: '@auth' },
      async ({ page, loginPage, usersPage }) => {
        const credentials = getLoginCredentials();
        if (!credentials) {
          test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this test');
          return;
        }

        await loginPage.goto();
        await loginPage.login(`  ${credentials.username}  `, credentials.password);

        await expect(page).toHaveURL(/\/usersPage\.html$/);
        await expect(usersPage.heading).toBeVisible();
      },
    );
  });

  test.describe('two-step verification', () => {
    test(
      'asks for the emailed code after the password',
      { tag: ['@auth', '@test-data'] },
      async ({ loginPage, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);

        await expect(loginPage.verifyHeading).toBeVisible();
        await expect(loginPage.codeSentMessage).toHaveText(
          `We emailed a 6-digit code to ${maskEmail(twoFactorUser.email)}. It works for 5 minutes.`,
        );
        await expect(loginPage.codeInput).toBeFocused();
        await expect(loginPage.usernameInput).toBeHidden();
        await expect(loginPage.passwordInput).toBeHidden();
        await expect(loginPage.demoAccount).toBeHidden();
      },
    );

    test(
      'signs in with the code from the email',
      { tag: ['@auth', '@test-data'] },
      async ({ page, loginPage, usersPage, accountApi, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();

        await loginPage.submitCode(await accountApi.latestSignInCode(twoFactorUser.email));

        await expect(page).toHaveURL(/\/usersPage\.html$/);
        await expect(usersPage.heading).toBeVisible();
      },
    );

    test(
      'rejects a wrong code and lets the user try again',
      { tag: ['@validation', '@test-data'] },
      async ({ page, loginPage, usersPage, accountApi, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();
        const code = await accountApi.latestSignInCode(twoFactorUser.email);

        await loginPage.submitCode(createWrongCode(code));

        await expect(loginPage.errorMessage).toHaveText("That code isn't right. 4 attempts left.");
        await expect(loginPage.codeInput).toHaveAttribute('aria-invalid', 'true');
        await expect(loginPage.verifyHeading).toBeVisible();

        await loginPage.submitCode(code);
        await expect(page).toHaveURL(/\/usersPage\.html$/);
        await expect(usersPage.heading).toBeVisible();
      },
    );

    test(
      'cancels the sign-in after five wrong codes',
      { tag: ['@validation', '@test-data'] },
      async ({ loginPage, accountApi, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();
        const wrongCode = createWrongCode(await accountApi.latestSignInCode(twoFactorUser.email));

        for (const attemptsLeft of ['4 attempts', '3 attempts', '2 attempts', '1 attempt']) {
          await loginPage.submitCode(wrongCode);
          await expect(loginPage.errorMessage).toHaveText(
            `That code isn't right. ${attemptsLeft} left.`,
          );
        }
        await loginPage.submitCode(wrongCode);

        await expect(loginPage.errorMessage).toHaveText('Too many wrong codes. Sign in again.');
        await expect(loginPage.heading).toBeVisible();
        await expect(loginPage.codeInput).toBeHidden();
        await expect(loginPage.passwordInput).toHaveValue('');
        await expect(loginPage.passwordInput).toBeFocused();
      },
    );

    test(
      'accepts only digits in the code, up to six',
      { tag: ['@validation', '@test-data'] },
      async ({ loginPage, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();

        await loginPage.codeInput.pressSequentially('12-34 ab5678');

        await expect(loginPage.codeInput).toHaveValue('123456');
      },
    );

    test(
      'requires all six digits before verifying',
      { tag: ['@validation', '@test-data'] },
      async ({ loginPage, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();

        await loginPage.submitCode('123');

        await expect(loginPage.errorMessage).toHaveText('Enter the 6-digit code from the email.');
        await expect(loginPage.codeInput).toHaveAttribute('aria-invalid', 'true');
        await expect(loginPage.codeInput).toBeFocused();
        await expect(loginPage.verifyHeading).toBeVisible();
      },
    );

    test(
      'waits 30 seconds before a new code can be sent',
      { tag: ['@auth', '@test-data'] },
      async ({ page, loginPage, twoFactorUser }) => {
        await page.clock.install();
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();

        await expect(loginPage.resendCodeButton).toBeDisabled();
        await expect(loginPage.resendCodeButton).toHaveText('Send a new code (30)');

        await page.clock.runFor(29_000);
        await expect(loginPage.resendCodeButton).toHaveText('Send a new code (1)');
        await expect(loginPage.resendCodeButton).toBeDisabled();

        await page.clock.runFor(1_000);
        await expect(loginPage.resendCodeButton).toHaveText('Send a new code');
        await expect(loginPage.resendCodeButton).toBeEnabled();
      },
    );

    test(
      'sends a new code that replaces the earlier one',
      { tag: ['@auth', '@test-data'] },
      async ({ page, loginPage, usersPage, accountApi, twoFactorUser }) => {
        await page.clock.install();
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();
        const firstCode = await accountApi.latestSignInCode(twoFactorUser.email);

        await page.clock.runFor(30_000);
        await loginPage.resendCodeButton.click();

        await expect(loginPage.notice).toHaveText(
          `We emailed a new code to ${maskEmail(twoFactorUser.email)}.`,
        );
        await expect(loginPage.codeInput).toBeFocused();
        await expect(loginPage.resendCodeButton).toBeDisabled();
        const newCode = await accountApi.latestSignInCode(twoFactorUser.email);

        // A new code matches the old one about once in a million runs; the old one then still works.
        test.skip(newCode === firstCode, 'The new code happens to equal the earlier one');
        await loginPage.submitCode(firstCode);
        await expect(loginPage.errorMessage).toHaveText("That code isn't right. 4 attempts left.");

        await loginPage.submitCode(newCode);
        await expect(page).toHaveURL(/\/usersPage\.html$/);
        await expect(usersPage.heading).toBeVisible();
      },
    );

    test(
      'goes back to the password step to use a different account',
      { tag: ['@auth', '@test-data'] },
      async ({ loginPage, twoFactorUser }) => {
        await loginPage.goto();
        await loginPage.login(twoFactorUser.username, twoFactorUser.password);
        await expect(loginPage.verifyHeading).toBeVisible();

        await loginPage.useDifferentAccountButton.click();

        await expect(loginPage.heading).toBeVisible();
        await expect(loginPage.codeInput).toBeHidden();
        await expect(loginPage.usernameInput).toBeFocused();
        await expect(loginPage.usernameInput).toHaveValue(twoFactorUser.username);
        await expect(loginPage.passwordInput).toHaveValue('');
        await expect(loginPage.demoAccount).toBeVisible();
      },
    );
  });

  test.describe('notices', () => {
    for (const { reason, message } of [
      { reason: 'expired', message: 'Your session has expired. Sign in again.' },
      { reason: 'signed-out', message: "You've signed out." },
    ]) {
      test(`explains a "${reason}" redirect`, async ({ loginPage }) => {
        await loginPage.goto({ reason });

        await expect(loginPage.notice).toHaveText(message);
        await expect(loginPage.errorMessage).toBeHidden();
      });
    }

    test('shows no notice for an unknown reason', async ({ loginPage }) => {
      await loginPage.goto({ reason: 'no-such-reason' });

      await expect(loginPage.heading).toBeVisible();
      await expect(loginPage.notice).toBeHidden();
    });

    test('fills in the username of a newly registered account', async ({ loginPage, testData }) => {
      await loginPage.goto({ registered: testData.newUser.username });

      await expect(loginPage.notice).toHaveText('Account created. Sign in with your new password.');
      await expect(loginPage.usernameInput).toHaveValue(testData.newUser.username);
      await expect(loginPage.passwordInput).toHaveValue('');
    });

    test('fills in the username after a password reset', async ({ loginPage, testData }) => {
      await loginPage.goto({ reset: '1', username: testData.newUser.username });

      await expect(loginPage.notice).toHaveText(
        'Password changed. Sign in with your new password.',
      );
      await expect(loginPage.usernameInput).toHaveValue(testData.newUser.username);
    });

    test('hides the notice once the form is submitted', async ({ loginPage }) => {
      await loginPage.goto({ reason: 'signed-out' });
      await expect(loginPage.notice).toBeVisible();

      await loginPage.submitButton.click();

      await expect(loginPage.notice).toBeHidden();
      await expect(loginPage.errorMessage).toHaveText('Enter your username and password.');
    });
  });

  test.describe('form controls', () => {
    test('shows and hides the password', async ({ loginPage, testData }) => {
      await loginPage.goto();
      await loginPage.passwordInput.fill(testData.signIn.wrongPassword);
      await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
      await expect(loginPage.passwordVisibilityToggle).toHaveAccessibleName('Show password');
      await expect(loginPage.passwordVisibilityToggle).toHaveAttribute('aria-pressed', 'false');

      await loginPage.passwordVisibilityToggle.click();

      await expect(loginPage.passwordInput).toHaveAttribute('type', 'text');
      await expect(loginPage.passwordInput).toHaveValue(testData.signIn.wrongPassword);
      await expect(loginPage.passwordVisibilityToggle).toHaveAccessibleName('Hide password');
      await expect(loginPage.passwordVisibilityToggle).toHaveAttribute('aria-pressed', 'true');

      await loginPage.passwordVisibilityToggle.click();

      await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
      await expect(loginPage.passwordVisibilityToggle).toHaveAccessibleName('Show password');
      await expect(loginPage.passwordVisibilityToggle).toHaveAttribute('aria-pressed', 'false');
    });

    test('fills in the demo account shown on the page', async ({ loginPage }) => {
      await loginPage.goto();
      await loginPage.submitButton.click();
      await expect(loginPage.errorMessage).toBeVisible();

      await loginPage.useDemoAccountButton.click();

      // The card shows "<username> / <password>"; the fields must hold exactly those values.
      const username = await loginPage.usernameInput.inputValue();
      const password = await loginPage.passwordInput.inputValue();
      expect(username).not.toBe('');
      expect(password).not.toBe('');
      await expect(loginPage.demoAccount).toContainText(`${username} / ${password}`);
      await expect(loginPage.errorMessage).toBeHidden();
      await expect(loginPage.usernameInput).not.toHaveAttribute('aria-invalid');
      await expect(loginPage.submitButton).toBeFocused();
    });

    test(
      'submits the form when Enter is pressed in the password field',
      { tag: '@validation' },
      async ({ loginPage, testData }) => {
        await loginPage.goto();
        await loginPage.usernameInput.fill(testData.signIn.unknownUsername);
        await loginPage.passwordInput.fill(testData.signIn.wrongPassword);

        await loginPage.passwordInput.press('Enter');

        await expect(loginPage.errorMessage).toHaveText('Incorrect username or password.');
      },
    );

    for (const { remember, title } of [
      { remember: true, title: 'keeps the session for 30 days with remember me' },
      { remember: false, title: 'ends the session with the browser without remember me' },
    ]) {
      test(title, { tag: '@auth' }, async ({ page, context, loginPage }) => {
        const credentials = getLoginCredentials();
        if (!credentials) {
          test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this test');
          return;
        }

        await loginPage.goto();
        await loginPage.rememberMeCheckbox.setChecked(remember);
        const signedInAt = Date.now();
        await loginPage.login(credentials.username, credentials.password);
        await expect(page).toHaveURL(/\/usersPage\.html$/);

        const sessionCookie = (await context.cookies()).find(({ name }) => name === 'session');
        expect(sessionCookie, 'session cookie').toBeDefined();
        if (remember) {
          const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
          // A minute either way allows for the time the sign-in took.
          expect(sessionCookie!.expires * 1000).toBeGreaterThan(signedInAt + thirtyDaysMs - 60_000);
          expect(sessionCookie!.expires * 1000).toBeLessThan(Date.now() + thirtyDaysMs + 60_000);
        } else {
          // -1 marks a cookie with no expiry date, which the browser drops when it closes.
          expect(sessionCookie!.expires).toBe(-1);
        }
      });
    }
  });
});
