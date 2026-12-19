import { passwordResetSubject } from '../api/utils/account-api-client.ts';
import { createUniqueUserData } from '../data/factories.ts';
import { assertTestDataTargetIsSafe } from '../utils/environment.ts';
import { expect, signedOutState, test } from './fixtures.ts';
import { ForgotPasswordPage } from './pages/forgot-password.page.ts';
import { passwordRules } from './pages/register.page.ts';

/** A password that meets every rule, for the new password in a reset. */
const newPassword = 'Brand-New-Pass-42!';

/** Message the sign-in page shows after a successful reset. */
const passwordChangedNotice = 'Password changed. Sign in with your new password.';

/** Forgot-password requests, the reset email, and choosing a new password from its link. */
test.describe('Password reset', { tag: '@password-reset' }, () => {
  // Resets are for signed-out visitors; each test gets its own workspace and inbox.
  test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test.describe('forgot password', () => {
    test('shows the forgot form with a sign-in link', async ({ loginPage, forgotPasswordPage }) => {
      await loginPage.goto();
      await loginPage.forgotPasswordLink.click();

      await expect(forgotPasswordPage.heading).toBeVisible();
      await expect(forgotPasswordPage.intro).toBeVisible();
      await expect(forgotPasswordPage.emailInput).toBeVisible();
      await expect(forgotPasswordPage.sendButton).toBeEnabled();
      await expect(forgotPasswordPage.errorMessage).toBeHidden();

      await forgotPasswordPage.backToSignInLink.click();
      await expect(loginPage.heading).toBeVisible();
    });

    test(
      'rejects an empty or malformed email',
      { tag: '@validation' },
      async ({ forgotPasswordPage }) => {
        await forgotPasswordPage.goto();

        await forgotPasswordPage.sendButton.click();
        await expect(forgotPasswordPage.errorMessage).toHaveText('Enter your email address.');
        await expect(forgotPasswordPage.emailInput).toHaveAttribute('aria-invalid', 'true');
        await expect(forgotPasswordPage.emailInput).toBeFocused();

        // Typing clears the marker until the form is submitted again.
        await forgotPasswordPage.emailInput.fill('not-an-email');
        await expect(forgotPasswordPage.emailInput).not.toHaveAttribute('aria-invalid');
        await forgotPasswordPage.sendButton.click();
        await expect(forgotPasswordPage.errorMessage).toHaveText('Enter a valid email address.');
        await expect(forgotPasswordPage.emailInput).toHaveAttribute('aria-invalid', 'true');
        await expect(forgotPasswordPage.heading).toBeVisible();
      },
    );

    test(
      'confirms the request and delivers a reset email for a known address',
      { tag: ['@test-data', '@e2e'] },
      async ({ baseURL, forgotPasswordPage, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));

        await forgotPasswordPage.goto();
        await forgotPasswordPage.requestLink(user.email);

        await expect(forgotPasswordPage.confirmation).toHaveText(
          ForgotPasswordPage.confirmationFor(user.email),
        );
        await expect(forgotPasswordPage.emailInput).toBeHidden();

        // The email arrives in the same workspace's inbox, with a link to the reset page.
        await forgotPasswordPage.openInboxLink.click();
        await expect(mailPage.heading).toBeVisible();
        await mailPage.getMessageButton(passwordResetSubject).click();

        await expect(mailPage.getOpenMessageHeading(passwordResetSubject)).toBeVisible();
        await expect(mailPage.openMessage).toContainText(`To ${user.email}`);
        await expect(
          mailPage.openMessage.getByRole('link', { name: 'Reset password' }),
        ).toHaveAttribute('href', /\/reset-password\.html\?token=[0-9a-f]+$/);
      },
    );

    test(
      'gives the same confirmation for an unknown address and sends no mail',
      { tag: '@validation' },
      async ({ forgotPasswordPage, mailPage, testData }) => {
        const unknownEmail = createUniqueUserData(testData.newUser).email;

        await forgotPasswordPage.goto();
        await forgotPasswordPage.requestLink(unknownEmail);

        // The confirmation does not reveal whether the address has an account.
        await expect(forgotPasswordPage.confirmation).toHaveText(
          ForgotPasswordPage.confirmationFor(unknownEmail),
        );

        await forgotPasswordPage.openInboxLink.click();
        await expect(mailPage.emptyState).toBeVisible();
        await expect(mailPage.messages).toHaveCount(0);
      },
    );

    test(
      'shows a busy button and a banner on server failure',
      { tag: '@mocked' },
      async ({ forgotPasswordPage, accountApiMock }) => {
        const request = await accountApiMock.hold('forgotPassword', 'POST');

        await forgotPasswordPage.goto();
        await forgotPasswordPage.requestLink('someone@example.test');
        await request.received;

        await expect(forgotPasswordPage.sendButton).toBeDisabled();
        await expect(forgotPasswordPage.sendButton).toHaveAttribute('aria-busy', 'true');
        await expect(forgotPasswordPage.errorMessage).toBeHidden();

        await request.release({
          status: 500,
          json: { message: 'The mail service is unavailable. Try again later.' },
        });

        await expect(forgotPasswordPage.errorMessage).toHaveText(
          'The mail service is unavailable. Try again later.',
        );
        await expect(forgotPasswordPage.sendButton).toBeEnabled();
        await expect(forgotPasswordPage.sendButton).not.toHaveAttribute('aria-busy');
        await expect(forgotPasswordPage.emailInput).toHaveValue('someone@example.test');
        await expect(forgotPasswordPage.openInboxLink).toBeHidden();
      },
    );
  });

  test.describe('reset link', () => {
    test('shows a needs-the-link message when the reset page has no token', async ({
      resetPasswordPage,
      forgotPasswordPage,
    }) => {
      await resetPasswordPage.goto();

      await expect(resetPasswordPage.heading).toBeVisible();
      await expect(resetPasswordPage.needsLinkMessage).toBeVisible();
      await expect(resetPasswordPage.newPasswordInput).toBeHidden();
      await expect(resetPasswordPage.backToSignInLink).toBeVisible();

      await resetPasswordPage.sendNewLinkLink.click();
      await expect(forgotPasswordPage.heading).toBeVisible();
    });

    test('shows the link-unusable state for an invalid token', async ({
      resetPasswordPage,
      loginPage,
    }) => {
      await resetPasswordPage.goto('/reset-password.html?token=not-a-real-token');

      await expect(resetPasswordPage.invalidLinkMessage).toBeVisible();
      await expect(resetPasswordPage.newPasswordInput).toBeHidden();
      await expect(resetPasswordPage.changePasswordButton).toBeHidden();
      await expect(resetPasswordPage.sendNewLinkLink).toHaveAttribute(
        'href',
        '/forgot-password.html',
      );

      await resetPasswordPage.backToSignInLink.click();
      await expect(loginPage.heading).toBeVisible();
    });

    test(
      'greets a valid link with the username and the rules checklist',
      { tag: '@test-data' },
      async ({ baseURL, resetPasswordPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));

        await resetPasswordPage.goto(await accountApi.requestPasswordResetLink(user.email));

        await expect(resetPasswordPage.getGreeting(user.username)).toBeVisible();
        await expect(resetPasswordPage.newPasswordInput).toBeFocused();
        await expect(resetPasswordPage.confirmPasswordInput).toBeVisible();
        await expect(resetPasswordPage.changePasswordButton).toBeVisible();
        await expect(resetPasswordPage.passwordRuleItems).toHaveText([...passwordRules]);

        // The checklist ticks off rules as the password is typed.
        await resetPasswordPage.newPasswordInput.fill('abc');
        await expect(resetPasswordPage.getPasswordRule('A lowercase letter')).toHaveAttribute(
          'data-met',
          'true',
        );
        await expect(resetPasswordPage.getPasswordRule('An uppercase letter')).toHaveAttribute(
          'data-met',
          'false',
        );
        await expect(resetPasswordPage.getPasswordRule('8 to 64 characters')).toHaveAttribute(
          'data-met',
          'false',
        );
      },
    );

    test(
      'rejects weak, username-containing and mismatched new passwords',
      { tag: ['@validation', '@test-data'] },
      async ({ page, baseURL, resetPasswordPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await resetPasswordPage.goto(await accountApi.requestPasswordResetLink(user.email));
        const { newPasswordInput, confirmPasswordInput, changePasswordButton, errorMessage } =
          resetPasswordPage;
        await expect(newPasswordInput).toBeFocused();

        // A weak password names every rule it breaks.
        await newPasswordInput.fill('abc');
        await changePasswordButton.click();
        await expect(errorMessage).toHaveText(
          'Password must have: 8 to 64 characters; an uppercase letter; a number; a symbol, such as ! or #.',
        );
        await expect(newPasswordInput).toHaveAttribute('aria-invalid', 'true');
        await expect(newPasswordInput).toBeFocused();

        // The username is refused in any letter case.
        await newPasswordInput.fill(`Xx-${user.username.toUpperCase()}-1`);
        await expect(newPasswordInput).not.toHaveAttribute('aria-invalid');
        await changePasswordButton.click();
        await expect(errorMessage).toHaveText("Password must have: doesn't contain your username.");
        await expect(newPasswordInput).toHaveAttribute('aria-invalid', 'true');

        await resetPasswordPage.changePassword(newPassword, 'Different-Pass-42!');
        await expect(errorMessage).toHaveText("The passwords don't match.");
        await expect(confirmPasswordInput).toHaveAttribute('aria-invalid', 'true');
        await expect(newPasswordInput).not.toHaveAttribute('aria-invalid');
        await expect(confirmPasswordInput).toBeFocused();

        // The form stays on the page, so the link is still usable.
        await expect(page).toHaveURL(/\/reset-password\.html\?token=/);
        await expect(changePasswordButton).toBeVisible();
      },
    );

    test(
      'changes the password so the new one signs in and the old one fails',
      { tag: ['@test-data', '@e2e'] },
      async ({ page, baseURL, resetPasswordPage, loginPage, usersPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const userData = createUniqueUserData(testData.newUser);
        const user = await accountApi.register(userData);

        await resetPasswordPage.goto(await accountApi.requestPasswordResetLink(user.email));
        await resetPasswordPage.changePassword(newPassword);

        await expect(page).toHaveURL(/\/index\.html\?reset=1&username=/);
        await expect(loginPage.notice).toHaveText(passwordChangedNotice);
        await expect(loginPage.usernameInput).toHaveValue(user.username);

        await loginPage.login(user.username, userData.password);
        await expect(loginPage.errorMessage).toHaveText('Incorrect username or password.');
        await expect(page).not.toHaveURL(/\/usersPage\.html$/);

        await loginPage.login(user.username, newPassword);
        await expect(page).toHaveURL(/\/usersPage\.html$/);
        await expect(usersPage.heading).toBeVisible();
      },
    );

    test(
      'rejects a reset link that was already used',
      { tag: '@test-data' },
      async ({ baseURL, resetPasswordPage, loginPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        const link = await accountApi.requestPasswordResetLink(user.email);

        await resetPasswordPage.goto(link);
        await resetPasswordPage.changePassword(newPassword);
        await expect(loginPage.notice).toHaveText(passwordChangedNotice);

        await resetPasswordPage.goto(link);
        await expect(resetPasswordPage.invalidLinkMessage).toBeVisible();
        await expect(resetPasswordPage.newPasswordInput).toBeHidden();
        await expect(resetPasswordPage.sendNewLinkLink).toBeVisible();
      },
    );

    test(
      'rejects a link whose account was deleted',
      { tag: '@test-data' },
      async ({ baseURL, resetPasswordPage, usersApi, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        const link = await accountApi.requestPasswordResetLink(user.email);
        // usersApi signs in to the browser's workspace, where the account was registered.
        await usersApi.deleteUser(user.id);

        await resetPasswordPage.goto(link);

        await expect(resetPasswordPage.accountGoneMessage).toBeVisible();
        await expect(resetPasswordPage.newPasswordInput).toBeHidden();
        await expect(resetPasswordPage.sendNewLinkLink).toBeVisible();
        await expect(resetPasswordPage.backToSignInLink).toBeVisible();
      },
    );

    // The server times the 30 minutes with its own clock, which neither page.clock nor any test
    // endpoint can move, so an expired link cannot be produced in a test.
    test.fixme('rejects a reset link after 30 minutes', { tag: '@test-data' }, async () => {});
  });
});
