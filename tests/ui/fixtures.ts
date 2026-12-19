import AxeBuilder from '@axe-core/playwright';
import type { BrowserContextOptions, PlaywrightWorkerArgs } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test as apiTest } from '../api/fixtures.ts';
import { requestApiKey } from '../api/utils/users-api-client.ts';
import { getLoginCredentials } from '../utils/environment.ts';
import { AccountApiMock } from './mocks/account-api-mock.ts';
import { TimingApiMock } from './mocks/timing-api-mock.ts';
import { UsersApiMock } from './mocks/users-api-mock.ts';
import { AppHeader } from './pages/app-header.page.ts';
import { ForgotPasswordPage } from './pages/forgot-password.page.ts';
import { LoginPage } from './pages/login.page.ts';
import { MailPage } from './pages/mail.page.ts';
import { NetworkSettingsPage } from './pages/network-settings.page.ts';
import { PlaygroundPage } from './pages/playground.page.ts';
import { RegisterPage } from './pages/register.page.ts';
import { ResetPasswordPage } from './pages/reset-password.page.ts';
import { UserDetailPage } from './pages/user-detail.page.ts';
import { UsersPage, workspaceStorageKey } from './pages/users.page.ts';

/** UI page objects and authenticated page resources injected into UI tests. */
type UiFixtures = {
  loginPage: LoginPage;
  usersPage: UsersPage;
  authenticatedUsersPage: UsersPage;
  makeAxeBuilder: () => AxeBuilder;
  usersApiMock: UsersApiMock;
  accountApiMock: AccountApiMock;
  registerPage: RegisterPage;
  forgotPasswordPage: ForgotPasswordPage;
  resetPasswordPage: ResetPasswordPage;
  mailPage: MailPage;
  userDetailPage: UserDetailPage;
  appHeader: AppHeader;
  playgroundPage: PlaygroundPage;
  networkSettings: NetworkSettingsPage;
  timingApiMock: TimingApiMock;
  /**
   * The users screen, signed in to the browser's own workspace with the `apiKey` login's session.
   * Use with `signedOutState`, so each test starts from the sample users and no other test
   * changes them.
   */
  isolatedUsersPage: UsersPage;
  /** The users page after `viewerUser` has signed in through the login page. */
  viewerUsersPage: UsersPage;
};

/** A browser storage state as an object (the option also accepts a path to a JSON file). */
type StorageState = Exclude<BrowserContextOptions['storageState'], string | undefined>;

/** WCAG 2.1 A and AA rule tags checked by accessibility tests. */
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * A signed-out browser state whose workspace (private copy of the users) is a new one chosen here.
 * Signing in from it works on that workspace, and the API fixtures sign in to the same one, so a
 * test can set up or clean up through the API the data its browser sees. Use it with
 * `test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) })`.
 */
export function signedOutState(baseURL: string | undefined): StorageState {
  if (!baseURL) {
    throw new Error('BASE_URL is required to build a signed-out browser state');
  }
  const workspace = `pw-${randomUUID()}`;
  return {
    cookies: [],
    origins: [
      {
        origin: new URL(baseURL).origin,
        localStorage: [{ name: workspaceStorageKey, value: workspace }],
      },
    ],
  };
}

/**
 * A signed-in browser state on a workspace (private copy of the users) of its own, made by signing
 * in through the API. Unlike the shared saved state, settings saved for the workspace, such as a
 * response delay or chaos mode, reach no other test. The API fixtures sign in to the same
 * workspace. Without login credentials it is signed out, so `authenticatedUsersPage` skips. Use it
 * with `test.use({ storageState: ({ playwright, baseURL }, use) => ... })`.
 */
export async function signedInOwnWorkspaceState(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
): Promise<StorageState> {
  const credentials = getLoginCredentials();
  if (!credentials || !baseURL) {
    return signedOutState(baseURL);
  }

  const workspace = `pw-${randomUUID()}`;
  const request = await playwright.request.newContext({ baseURL });
  try {
    // Signing in sets the HttpOnly session cookie on this request context.
    await requestApiKey(request, credentials, workspace);
    const { cookies } = await request.storageState();
    return {
      cookies,
      origins: [
        {
          origin: new URL(baseURL).origin,
          localStorage: [{ name: workspaceStorageKey, value: workspace }],
        },
      ],
    };
  } finally {
    await request.dispose();
  }
}

/** Reads the workspace a browser storage state (a file path or object) uses for the app's origin. */
async function readStorageStateWorkspace(
  storageState: BrowserContextOptions['storageState'],
  baseURL: string | undefined,
): Promise<string | undefined> {
  if (!storageState || !baseURL) {
    return undefined;
  }
  const state: StorageState =
    typeof storageState === 'string'
      ? JSON.parse(await readFile(storageState, 'utf8'))
      : storageState;
  const origin = new URL(baseURL).origin;
  return state.origins
    ?.find((entry) => entry.origin === origin)
    ?.localStorage.find((item) => item.name === workspaceStorageKey)?.value;
}

/** UI fixtures layered on top of shared API and test-data fixtures. */
export const test = apiTest.extend<UiFixtures>({
  // Each browser works on its own workspace, so API set-up and clean-up must sign in to the same one.
  apiWorkspace: async ({ storageState, baseURL }, use) => {
    await use(await readStorageStateWorkspace(storageState, baseURL));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  usersPage: async ({ page }, use) => {
    await use(new UsersPage(page));
  },

  authenticatedUsersPage: async ({ page, usersPage }, use) => {
    const credentials = getLoginCredentials();
    if (!credentials) {
      apiTest.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run authenticated users tests');
      return;
    }

    await page.goto('/usersPage.html');
    await expect(usersPage.heading).toBeVisible();
    await expect(page).toHaveURL(/\/usersPage\.html$/);
    await use(usersPage);
  },

  makeAxeBuilder: async ({ page }, use) => {
    await use(() => new AxeBuilder({ page }).withTags(wcagTags));
  },

  usersApiMock: async ({ page }, use) => {
    await use(new UsersApiMock(page));
  },

  accountApiMock: async ({ page }, use) => {
    await use(new AccountApiMock(page));
  },

  registerPage: async ({ page }, use) => {
    await use(new RegisterPage(page));
  },

  forgotPasswordPage: async ({ page }, use) => {
    await use(new ForgotPasswordPage(page));
  },

  resetPasswordPage: async ({ page }, use) => {
    await use(new ResetPasswordPage(page));
  },

  mailPage: async ({ page }, use) => {
    await use(new MailPage(page));
  },

  userDetailPage: async ({ page }, use) => {
    await use(new UserDetailPage(page));
  },

  appHeader: async ({ page }, use) => {
    await use(new AppHeader(page));
  },

  playgroundPage: async ({ page }, use) => {
    await use(new PlaygroundPage(page));
  },

  networkSettings: async ({ page }, use) => {
    await use(new NetworkSettingsPage(page));
  },

  timingApiMock: async ({ page }, use) => {
    await use(new TimingApiMock(page));
  },

  isolatedUsersPage: async ({ context, baseURL, apiKey, usersPage }, use) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required to sign in to a workspace');
    }
    // A login key is also a session: the app reads it from the HttpOnly "session" cookie.
    await context.addCookies([{ name: 'session', value: apiKey, url: baseURL }]);
    await usersPage.goto();
    await expect(usersPage.heading).toBeVisible();
    await expect(usersPage.userRows.first()).toBeVisible();
    await use(usersPage);
  },

  viewerUsersPage: async ({ page, loginPage, usersPage, viewerUser }, use) => {
    await loginPage.goto();
    await loginPage.login(viewerUser.username, viewerUser.password);
    await expect(page).toHaveURL(/\/usersPage\.html$/);
    await expect(usersPage.currentUserAccess).toHaveText('Viewer');
    await expect(usersPage.userRows.first()).toBeVisible();
    await use(usersPage);
  },
});

export { expect };
