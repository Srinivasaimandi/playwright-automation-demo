import { createUniqueUserData } from '../data/factories.ts';
import { assertTestDataTargetIsSafe } from '../utils/environment.ts';
import { escapeRegExp } from '../utils/regexp.ts';
import { expect, signedOutState, test } from './fixtures.ts';
import { passwordRules } from './pages/register.page.ts';

/** Message the sign-in page shows after a successful registration. */
const accountCreatedNotice = 'Account created. Sign in with your new password.';

/** Self-registration: the form, its validation, and creating an account. */
test.describe('Registration', { tag: '@register' }, () => {
  // Registration is for signed-out visitors; each test gets its own workspace and inbox.
  test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test.beforeEach(async ({ registerPage }) => {
    await registerPage.goto();
  });

  test(
    'shows the registration form and a live password checklist',
    { tag: '@smoke' },
    async ({ registerPage }) => {
      await expect(registerPage.heading).toBeVisible();
      for (const field of [
        registerPage.nameInput,
        registerPage.emailInput,
        registerPage.usernameInput,
        registerPage.passwordInput,
        registerPage.confirmPasswordInput,
      ]) {
        await expect(field).toBeVisible();
      }
      await expect(registerPage.twoFactorCheckbox).not.toBeChecked();
      await expect(registerPage.submitButton).toBeEnabled();

      // The checklist starts unmet and updates as the password is typed.
      await expect(registerPage.passwordRuleItems).toHaveText([...passwordRules]);
      await expect(registerPage.getPasswordRule('8 to 64 characters')).toHaveAttribute(
        'data-met',
        'false',
      );

      await registerPage.passwordInput.fill('abc');
      await expect(registerPage.getPasswordRule('A lowercase letter')).toHaveAttribute(
        'data-met',
        'true',
      );
      for (const rule of [
        '8 to 64 characters',
        'An uppercase letter',
        'A number',
        'A symbol, such as ! or #',
      ] as const) {
        await expect(registerPage.getPasswordRule(rule)).toHaveAttribute('data-met', 'false');
      }

      await registerPage.passwordInput.fill('Abcdef1!');
      for (const rule of passwordRules) {
        await expect(registerPage.getPasswordRule(rule)).toHaveAttribute('data-met', 'true');
      }

      // A username that appears in the password breaks the last rule at once.
      await registerPage.usernameInput.fill('abcdef');
      await expect(registerPage.getPasswordRule("Doesn't contain your username")).toHaveAttribute(
        'data-met',
        'false',
      );
    },
  );

  test(
    'shows an error under every required field when submitted empty',
    { tag: '@validation' },
    async ({ registerPage }) => {
      await registerPage.submitButton.click();

      const fields = [
        { input: registerPage.nameInput, error: 'Name is required.' },
        { input: registerPage.emailInput, error: 'Email is required.' },
        { input: registerPage.usernameInput, error: 'Username is required.' },
        { input: registerPage.passwordInput, error: 'Password is required.' },
        { input: registerPage.confirmPasswordInput, error: 'Type the password again.' },
      ];
      for (const { input, error } of fields) {
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        await expect(input).toHaveAccessibleDescription(new RegExp(escapeRegExp(error)));
        await expect(registerPage.getFieldError(error)).toBeVisible();
      }
      await expect(registerPage.nameInput).toBeFocused();
      await expect(registerPage.heading).toBeVisible();

      // Typing in a field clears only its own error.
      await registerPage.nameInput.fill('Ada');
      await expect(registerPage.getFieldError('Name is required.')).toBeHidden();
      await expect(registerPage.nameInput).not.toHaveAttribute('aria-invalid');
      await expect(registerPage.getFieldError('Email is required.')).toBeVisible();
    },
  );

  test(
    'rejects each password that breaks a rule',
    { tag: '@validation' },
    async ({ registerPage, testData }) => {
      // These cases fail in the browser, so nothing reaches the server.
      const user = { ...createUniqueUserData(testData.newUser), username: 'ruleuser' };
      const cases = [
        { why: '7 characters', password: 'Ab1!xyz', unmet: '8 to 64 characters' },
        { why: '65 characters', password: `Aa1!${'b'.repeat(61)}`, unmet: '8 to 64 characters' },
        { why: 'no uppercase letter', password: 'valid#pass1', unmet: 'an uppercase letter' },
        { why: 'no lowercase letter', password: 'VALID#PASS1', unmet: 'a lowercase letter' },
        { why: 'no number', password: 'Valid#Passx', unmet: 'a number' },
        { why: 'no symbol', password: 'ValidPass123', unmet: 'a symbol, such as ! or #' },
        { why: 'a space', password: 'Valid# Pass1', unmet: 'no spaces' },
        {
          why: 'the username in another case',
          password: 'My#RULEUSER1a',
          unmet: "doesn't contain your username",
        },
      ];

      for (const { why, password, unmet } of cases) {
        await test.step(`rejects ${why}`, async () => {
          await registerPage.register({ ...user, password });

          await expect(registerPage.getFieldError(`Password must have: ${unmet}.`)).toBeVisible();
          await expect(registerPage.passwordInput).toHaveAttribute('aria-invalid', 'true');
          await expect(registerPage.passwordInput).toBeFocused();
          await expect(registerPage.heading).toBeVisible();
        });
      }
    },
  );

  test(
    'flags a mismatched password confirmation',
    { tag: '@validation' },
    async ({ registerPage, testData }) => {
      const user = createUniqueUserData(testData.newUser);
      await registerPage.fillForm(user, `${user.password}x`);
      await registerPage.submitButton.click();

      await expect(registerPage.getFieldError("The passwords don't match.")).toBeVisible();
      await expect(registerPage.confirmPasswordInput).toHaveAttribute('aria-invalid', 'true');
      await expect(registerPage.confirmPasswordInput).toBeFocused();
      await expect(registerPage.passwordInput).not.toHaveAttribute('aria-invalid');
      await expect(registerPage.heading).toBeVisible();
    },
  );

  test(
    'shows the server banner and focuses the field when the username is taken',
    { tag: ['@validation', '@test-data'] },
    async ({ baseURL, registerPage, accountApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const existing = createUniqueUserData(testData.newUser);
      const newcomer = createUniqueUserData(testData.newUser);
      await accountApi.register(existing);

      await registerPage.register({ ...newcomer, username: existing.username });

      await expect(registerPage.errorBanner).toHaveText(
        `Username ${existing.username} already exists`,
      );
      await expect(registerPage.usernameInput).toHaveAttribute('aria-invalid', 'true');
      await expect(registerPage.usernameInput).toBeFocused();
      await expect(registerPage.heading).toBeVisible();
    },
  );

  test(
    'creates a viewer account, redirects to login, and signs in with viewer access',
    { tag: ['@test-data', '@e2e'] },
    async ({ page, baseURL, registerPage, loginPage, usersPage, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const user = createUniqueUserData(testData.newUser);

      await registerPage.register(user);

      await expect(loginPage.heading).toBeVisible();
      await expect(loginPage.notice).toHaveText(accountCreatedNotice);
      await expect(loginPage.usernameInput).toHaveValue(user.username);

      await loginPage.passwordInput.fill(user.password);
      await loginPage.submitButton.click();

      await expect(page).toHaveURL(/\/usersPage\.html$/);
      await expect(usersPage.heading).toBeVisible();
      await expect(usersPage.currentUserAccess).toHaveText('Viewer');
      await expect(usersPage.viewerNotice).toHaveText(
        'You have view-only access. Ask an admin to add, change or delete users.',
      );
      await expect(usersPage.addUserButton).toBeHidden();
    },
  );

  test('rejects a malformed email', { tag: '@validation' }, async ({ registerPage, testData }) => {
    const user = createUniqueUserData(testData.newUser);
    await registerPage.fillForm(user);

    for (const malformed of ['not-an-email', 'missing@tld', 'two words@example.test']) {
      await test.step(`rejects "${malformed}"`, async () => {
        await registerPage.emailInput.fill(malformed);
        await registerPage.submitButton.click();

        await expect(registerPage.getFieldError('Enter a valid email address.')).toBeVisible();
        await expect(registerPage.emailInput).toHaveAttribute('aria-invalid', 'true');
        await expect(registerPage.emailInput).toBeFocused();
        await expect(registerPage.heading).toBeVisible();
      });
    }
  });

  test(
    'accepts passwords of exactly 8 and 64 characters',
    { tag: ['@validation', '@test-data'] },
    async ({ baseURL, registerPage, loginPage, testData }) => {
      assertTestDataTargetIsSafe(baseURL);

      for (const password of ['Aa1!bcde', `Aa1!${'b'.repeat(60)}`]) {
        await test.step(`registers with a ${password.length}-character password`, async () => {
          const user = { ...createUniqueUserData(testData.newUser), password };
          await registerPage.goto();
          await registerPage.register(user);

          await expect(loginPage.notice).toHaveText(accountCreatedNotice);
          await expect(loginPage.usernameInput).toHaveValue(user.username);
        });
      }
    },
  );

  test(
    'shows the server banner when the email is already registered',
    { tag: ['@validation', '@test-data'] },
    async ({ baseURL, registerPage, accountApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const existing = createUniqueUserData(testData.newUser);
      const newcomer = createUniqueUserData(testData.newUser);
      await accountApi.register(existing);

      await registerPage.register({ ...newcomer, email: existing.email });

      await expect(registerPage.errorBanner).toHaveText(`Email ${existing.email} already exists`);
      await expect(registerPage.emailInput).toHaveAttribute('aria-invalid', 'true');
      await expect(registerPage.emailInput).toBeFocused();
      await expect(registerPage.heading).toBeVisible();
    },
  );

  test(
    'requires a verification code at sign-in when two-step verification is chosen at registration',
    { tag: ['@test-data', '@e2e'] },
    async ({ page, baseURL, registerPage, loginPage, usersPage, accountApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const user = createUniqueUserData(testData.newUser);

      await registerPage.fillForm(user);
      await registerPage.twoFactorCheckbox.check();
      await registerPage.submitButton.click();
      await expect(loginPage.notice).toHaveText(accountCreatedNotice);

      // The password alone no longer signs in: a code step follows.
      await loginPage.passwordInput.fill(user.password);
      await loginPage.submitButton.click();
      await expect(loginPage.verifyHeading).toBeVisible();
      await expect(loginPage.codeSentMessage).toBeVisible();

      // The code comes from the same workspace inbox the /mail page shows.
      await loginPage.submitCode(await accountApi.latestSignInCode(user.email));

      await expect(page).toHaveURL(/\/usersPage\.html$/);
      await expect(usersPage.heading).toBeVisible();
    },
  );

  test(
    'disables submit while the request is in flight',
    { tag: '@mocked' },
    async ({ registerPage, loginPage, accountApiMock, testData }) => {
      const user = createUniqueUserData(testData.newUser);
      const registration = await accountApiMock.hold('register', 'POST');

      await registerPage.register(user);
      await registration.received;

      await expect(registerPage.submitButton).toBeDisabled();
      await expect(registerPage.submitButton).toHaveAttribute('aria-busy', 'true');

      await registration.release({
        status: 201,
        json: { message: 'Account created. You can sign in now.', workspace: 'mock', user },
      });

      await expect(loginPage.heading).toBeVisible();
      await expect(loginPage.notice).toHaveText(accountCreatedNotice);
    },
  );

  test(
    'shows a fallback banner on a server error',
    { tag: '@mocked' },
    async ({ registerPage, accountApiMock, testData }) => {
      const user = createUniqueUserData(testData.newUser);
      await accountApiMock.fulfill('register', 'POST', { status: 500, json: {} });

      await registerPage.register(user);

      await expect(registerPage.errorBanner).toHaveText("Couldn't create the account.");
      await expect(registerPage.submitButton).toBeEnabled();
      await expect(registerPage.heading).toBeVisible();
      await expect(registerPage.usernameInput).toHaveValue(user.username);
    },
  );

  test('toggles password visibility and links back to sign in', async ({
    page,
    registerPage,
    loginPage,
  }) => {
    const toggle = registerPage.passwordVisibilityToggle;
    await registerPage.passwordInput.fill('Valid#Pass123');
    await expect(registerPage.passwordInput).toHaveAttribute('type', 'password');
    await expect(toggle).toHaveAccessibleName('Show password');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await toggle.click();
    await expect(registerPage.passwordInput).toHaveAttribute('type', 'text');
    await expect(registerPage.passwordInput).toHaveValue('Valid#Pass123');
    await expect(toggle).toHaveAccessibleName('Hide password');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await toggle.click();
    await expect(registerPage.passwordInput).toHaveAttribute('type', 'password');
    await expect(toggle).toHaveAccessibleName('Show password');

    await registerPage.signInLink.click();
    await expect(loginPage.heading).toBeVisible();
    await expect(page).not.toHaveURL(/register\.html/);
  });
});
