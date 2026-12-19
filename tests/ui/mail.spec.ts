import { randomUUID } from 'node:crypto';
import {
  AccountApiClient,
  passwordResetSubject,
  signInCodeSubject,
} from '../api/utils/account-api-client.ts';
import { createUniqueUserData } from '../data/factories.ts';
import { assertTestDataTargetIsSafe, getLoginCredentials } from '../utils/environment.ts';
import { escapeRegExp } from '../utils/regexp.ts';
import { expect, signedOutState, test } from './fixtures.ts';

/** The test inbox: the emails the app sends, kept per workspace. */
test.describe('Mail inbox', { tag: '@mail' }, () => {
  test.describe('in a fresh workspace', () => {
    // Each test gets its own workspace, so its inbox starts empty and no other test writes to it.
    test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) });

    test('shows the empty state in a fresh workspace', async ({ mailPage, accountApi }) => {
      await mailPage.goto();

      await expect(mailPage.getHeadingWithCount(0)).toBeVisible();
      await expect(mailPage.emptyState).toBeVisible();
      await expect(mailPage.emptyStateHint).toBeVisible();
      await expect(mailPage.messageButtons).toHaveCount(0);
      await expect(mailPage.refreshButton).toBeEnabled();
      await expect(mailPage.emptyInboxButton).toBeEnabled();
      await expect(mailPage.workspaceId).toHaveText(accountApi.workspace);
    });

    test(
      'lists a message after a password-reset request',
      { tag: '@test-data' },
      async ({ baseURL, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(user.email);

        await mailPage.goto();

        await expect(mailPage.getHeadingWithCount(1)).toBeVisible();
        await expect(mailPage.messageButtons).toHaveCount(1);
        await expect(mailPage.messageButtons).toHaveAccessibleName(
          new RegExp(`^${escapeRegExp(user.email)} .+ ${passwordResetSubject}$`),
        );
        await expect(mailPage.choosePrompt).toBeVisible();
      },
    );

    test(
      'opens a message showing subject, recipient, date and body, with ?open= in the URL and the read state set',
      { tag: '@test-data' },
      async ({ page, baseURL, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(user.email);
        await mailPage.goto();
        const item = mailPage.getMessageButton(passwordResetSubject);
        await expect(item).toHaveAttribute('data-read', 'false');

        await item.click();

        await expect(page).toHaveURL(/\/mail\.html\?open=\w+$/);
        await expect(mailPage.getOpenMessageHeading(passwordResetSubject)).toBeVisible();
        await expect(mailPage.openMessage).toContainText(`To ${user.email}`);
        await expect(mailPage.openMessageTime).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
        await expect(mailPage.openMessageTime).not.toBeEmpty();
        await expect(mailPage.openMessage).toContainText(`Hi ${user.name},`);
        await expect(mailPage.openMessage).toContainText(
          `We got a request to reset the password for ${user.username}. Open this link within 30 minutes to choose a new one:`,
        );
        await expect(mailPage.openMessageResetLink).toHaveAttribute(
          'href',
          /\/reset-password\.html\?token=[0-9a-f]+$/,
        );
        await expect(mailPage.openMessage).toContainText(
          "If you didn't ask for this, you can ignore this email; your password won't change.",
        );
        await expect(item).toHaveAttribute('data-read', 'true');
        await expect(item).toHaveAttribute('aria-current', 'true');
      },
    );

    test(
      'follows the reset button in an email to the reset page',
      { tag: ['@test-data', '@e2e'] },
      async ({ page, baseURL, mailPage, resetPasswordPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(user.email);
        await mailPage.goto();
        await mailPage.getMessageButton(passwordResetSubject).click();

        await mailPage.openMessageResetLink.click();

        await expect(page).toHaveURL(/\/reset-password\.html\?token=[0-9a-f]+$/);
        await expect(resetPasswordPage.heading).toBeVisible();
        await expect(resetPasswordPage.getGreeting(user.username)).toBeVisible();
        await expect(resetPasswordPage.newPasswordInput).toBeVisible();
        await expect(resetPasswordPage.confirmPasswordInput).toBeVisible();
        await expect(resetPasswordPage.changePasswordButton).toBeEnabled();
      },
    );

    test(
      'empties the inbox with one click and no confirmation',
      { tag: '@test-data' },
      async ({ page, baseURL, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(user.email);
        await accountApi.requestPasswordReset(user.email);
        await mailPage.goto();
        await expect(mailPage.getHeadingWithCount(2)).toBeVisible();
        await mailPage.messageButtons.first().click();
        await expect(page).toHaveURL(/\?open=\w+$/);

        // A confirmation dialog would be recorded here, and fail the check below.
        const dialogs: string[] = [];
        page.on('dialog', (dialog) => {
          dialogs.push(dialog.message());
          void dialog.dismiss();
        });

        await mailPage.emptyInboxButton.click();

        await expect(mailPage.getHeadingWithCount(0)).toBeVisible();
        await expect(mailPage.emptyState).toBeVisible();
        await expect(mailPage.messageButtons).toHaveCount(0);
        await expect(mailPage.openMessage).toBeHidden();
        await expect(page).not.toHaveURL(/open=/);
        expect(dialogs).toEqual([]);
        expect(await accountApi.inbox()).toEqual([]);
      },
    );

    test(
      'shows the verification code in a sign-in email',
      { tag: '@test-data' },
      async ({ baseURL, mailPage, accountApi, twoFactorUser }) => {
        assertTestDataTargetIsSafe(baseURL);
        await accountApi.startSignIn(twoFactorUser.username, twoFactorUser.password);
        const code = await accountApi.latestSignInCode(twoFactorUser.email);

        await mailPage.goto();
        await mailPage.getMessageButton(signInCodeSubject).click();

        await expect(mailPage.getOpenMessageHeading(signInCodeSubject)).toBeVisible();
        await expect(mailPage.openMessage).toContainText(`To ${twoFactorUser.email}`);
        await expect(mailPage.openMessage).toContainText('Use this code to finish signing in:');
        await expect(mailPage.openMessageCode).toHaveText(/^\d{6}$/);
        await expect(mailPage.openMessageCode).toHaveText(code);
        await expect(mailPage.openMessage).toContainText('It works for 5 minutes.');
        // Sign-in emails carry a code, not a reset link.
        await expect(mailPage.openMessageResetLink).toHaveCount(0);
      },
    );

    test(
      'opens the message named in the ?open= parameter',
      { tag: '@test-data' },
      async ({ page, baseURL, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(user.email);
        const [{ id }] = await accountApi.inbox(user.email);

        await mailPage.goto({ open: id });

        await expect(mailPage.getOpenMessageHeading(passwordResetSubject)).toBeVisible();
        await expect(mailPage.openMessage).toContainText(`To ${user.email}`);
        await expect(mailPage.getMessageButton(passwordResetSubject)).toHaveAttribute(
          'aria-current',
          'true',
        );
        await expect(page).toHaveURL(new RegExp(`\\?open=${id}$`));
      },
    );

    test(
      'picks up new mail on refresh and by the 5-second polling',
      { tag: '@test-data' },
      async ({ page, baseURL, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        // The page polls every 5 seconds; the fake clock triggers a poll without waiting.
        await page.clock.install();
        await mailPage.goto();
        await expect(mailPage.emptyState).toBeVisible();

        await accountApi.requestPasswordReset(user.email);
        await page.clock.runFor(5000);
        await expect(mailPage.messageButtons).toHaveCount(1);
        await expect(mailPage.getHeadingWithCount(1)).toBeVisible();

        await accountApi.requestPasswordReset(user.email);
        await mailPage.refreshButton.click();
        await expect(mailPage.messageButtons).toHaveCount(2);
        await expect(mailPage.getHeadingWithCount(2)).toBeVisible();
      },
    );

    test(
      "keeps each workspace's inbox separate",
      { tag: '@test-data' },
      async ({ request, baseURL, mailPage, accountApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const otherApi = new AccountApiClient(request, `pw-${randomUUID()}`);
        const mine = await accountApi.register(createUniqueUserData(testData.newUser));
        const theirs = await otherApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(mine.email);
        await otherApi.requestPasswordReset(theirs.email);

        await mailPage.goto();
        await expect(mailPage.workspaceId).toHaveText(accountApi.workspace);
        await expect(mailPage.messageButtons).toHaveCount(1);
        await expect(mailPage.messageButtons).toHaveAccessibleName(
          new RegExp(`^${escapeRegExp(mine.email)} `),
        );

        await mailPage.goto({ workspace: otherApi.workspace });
        await expect(mailPage.workspaceId).toHaveText(otherApi.workspace);
        await expect(mailPage.messageButtons).toHaveCount(1);
        await expect(mailPage.messageButtons).toHaveAccessibleName(
          new RegExp(`^${escapeRegExp(theirs.email)} `),
        );
      },
    );

    // The page only opens ids that are in its list, so "not found" shows when a listed message is
    // gone by the time it is opened. The mock stands in for that race, which polling makes flaky.
    test(
      'shows "Message not found" for an unknown id',
      { tag: ['@mocked', '@test-data'] },
      async ({ baseURL, mailPage, accountApi, accountApiMock, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const user = await accountApi.register(createUniqueUserData(testData.newUser));
        await accountApi.requestPasswordReset(user.email);
        await accountApiMock.fulfill('mailMessage', 'GET', {
          status: 404,
          json: { message: 'Message not found' },
        });
        await mailPage.goto();

        await mailPage.getMessageButton(passwordResetSubject).click();

        await expect(mailPage.notFoundMessage).toBeVisible();
        await expect(mailPage.notFoundHint).toBeVisible();
        await expect(mailPage.openMessage).toBeHidden();
      },
    );

    test(
      'shows an inbox load error',
      { tag: '@mocked' },
      async ({ page, mailPage, accountApiMock }) => {
        await accountApiMock.fulfill('mail', 'GET', { status: 500, json: {} });

        await mailPage.goto();

        await expect(mailPage.loadError).toBeVisible();
        await expect(page.getByText('Request failed (500)')).toBeVisible();
        await expect(mailPage.messageButtons).toHaveCount(0);
        await expect(mailPage.refreshButton).toBeEnabled();
      },
    );
  });

  // The users page needs a session, so this test keeps the signed-in admin.
  test('navigates between inbox, users and playground', async ({ page, mailPage, usersPage }) => {
    test.skip(!getLoginCredentials(), 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this test');
    await mailPage.goto();
    await expect(mailPage.heading).toBeVisible();
    await expect(mailPage.getNavLink('Inbox')).toHaveAttribute('aria-current', 'page');

    await mailPage.getNavLink('Users').click();
    await expect(page).toHaveURL(/\/usersPage\.html$/);
    await expect(usersPage.heading).toBeVisible();

    await mailPage.getNavLink('Inbox').click();
    await expect(page).toHaveURL(/\/mail(\.html)?$/);
    await expect(mailPage.heading).toBeVisible();

    await mailPage.getNavLink('Playground').click();
    await expect(page).toHaveURL(/\/playground\/$/);
    await expect(page.getByRole('heading', { name: 'Playground', level: 1 })).toBeVisible();

    await mailPage.getNavLink('Inbox').click();
    await expect(page).toHaveURL(/\/mail(\.html)?$/);
    await expect(mailPage.heading).toBeVisible();
  });
});
