import AxeBuilder from '@axe-core/playwright';
import type { BrowserContextOptions } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test as apiTest } from '../api/fixtures.ts';
import { getLoginCredentials } from '../utils/environment.ts';
import { UsersApiMock } from './mocks/users-api-mock.ts';
import { LoginPage } from './pages/login.page.ts';
import { UsersPage, workspaceStorageKey } from './pages/users.page.ts';

/** UI page objects and authenticated page resources injected into UI tests. */
type UiFixtures = {
  loginPage: LoginPage;
  usersPage: UsersPage;
  authenticatedUsersPage: UsersPage;
  makeAxeBuilder: () => AxeBuilder;
  usersApiMock: UsersApiMock;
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
});

export { expect };
