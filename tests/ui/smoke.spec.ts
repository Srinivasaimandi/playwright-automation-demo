import { getLoginCredentials } from '../utils/environment.ts';
import { expect, signedOutState, test } from './fixtures.ts';
import type { Page } from '@playwright/test';

/**
 * Responses that are expected while signed out: the sign-in page asks `GET /api/me` whether the
 * browser is already signed in, and a 401 means it is not. The browser logs each such 401 as a
 * console error for the request's URL.
 */
const expectedSignedOutResponses = [{ status: 401, path: '/api/me' }];

function collectSmokeDiagnostics(page: Page, relevantOrigins: string[]) {
  const origins = new Set(relevantOrigins.map((url) => new URL(url).origin));
  const errors: string[] = [];
  const isExpected = (url: string, status?: number) =>
    expectedSignedOutResponses.some(
      (expected) =>
        new URL(url).pathname === expected.path &&
        (status === undefined || status === expected.status),
    );
  const isRelevant = (url: string) => {
    try {
      return origins.has(new URL(url).origin);
    } catch {
      return false;
    }
  };

  page.on('console', (message) => {
    const url = message.location().url;
    if (
      message.type() === 'error' &&
      isRelevant(url) &&
      !(isExpected(url) && message.text().includes('401'))
    ) {
      errors.push(`Console error: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => errors.push(`Uncaught page error: ${error.message}`));
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText;
    if (isRelevant(request.url()) && failure !== 'net::ERR_ABORTED') {
      errors.push(`Request failed: ${request.method()} ${request.url()} (${failure ?? 'unknown'})`);
    }
  });
  page.on('response', (response) => {
    if (
      isRelevant(response.url()) &&
      response.status() >= 400 &&
      !isExpected(response.url(), response.status())
    ) {
      errors.push(`HTTP ${response.status()}: ${response.request().method()} ${response.url()}`);
    }
  });

  return {
    assertNoErrors() {
      expect(errors, 'Unexpected browser or same-origin network errors').toEqual([]);
    },
  };
}

/** Smoke checks for the real app home page and its Swagger navigation. */
test.describe('Application home smoke tests', { tag: '@smoke' }, () => {
  // The home page is the sign-in page, which a signed-in browser skips.
  test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test('loads the application home page and login form', async ({ page, loginPage, baseURL }) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for UI smoke diagnostics');
    }
    const diagnostics = collectSmokeDiagnostics(page, [baseURL]);
    await page.goto('/');

    await expect(page).toHaveTitle('Sign in · Users App');
    await expect(page.getByText('Manage users and explore the demo API.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'API docs' })).toHaveAttribute(
      'href',
      /\/api-docs\/?$/,
    );
    await expect(page.getByRole('link', { name: 'GraphQL' })).toHaveAttribute('href', /\/graphql$/);
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.usernameInput).toBeVisible();
    await expect(loginPage.passwordInput).toBeVisible();
    await expect(loginPage.submitButton).toBeEnabled();
    diagnostics.assertNoErrors();
  });

  test.skip('opens the Swagger documentation from the home page', async ({ page, baseURL }) => {
    if (!baseURL) {
      throw new Error('BASE_URL is required for UI smoke diagnostics');
    }
    const diagnostics = collectSmokeDiagnostics(page, [baseURL]);
    await page.goto('/');

    const docsLink = page.getByRole('link', { name: 'API docs' });
    const docsHref = await docsLink.getAttribute('href');
    if (!docsHref) {
      throw new Error('API docs link is missing its href');
    }
    const docsOrigin = new URL(docsHref, baseURL).origin;
    const docsDiagnostics: ReturnType<typeof collectSmokeDiagnostics>[] = [];
    page.on('popup', (popup) => {
      docsDiagnostics.push(collectSmokeDiagnostics(popup, [docsOrigin]));
    });

    const docsPagePromise = page.waitForEvent('popup');
    await docsLink.click();
    const docsPage = await docsPagePromise;

    await expect(docsPage).toHaveURL(/\/api-docs\/$/);
    await expect(docsPage).toHaveTitle('Swagger UI');
    await expect(docsPage.getByRole('heading', { name: /Users App API/ })).toBeVisible();
    diagnostics.assertNoErrors();
    expect(docsDiagnostics).toHaveLength(1);
    docsDiagnostics[0].assertNoErrors();
  });
});

/** Header controls shared by every screen: the theme switch and the signed-in user. */
test.describe('Shared chrome', { tag: '@smoke' }, () => {
  // These tests start signed out, each in a new workspace; logging out revokes the session key,
  // which must not be the one the shared signed-in state uses.
  test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test('keeps the chosen theme after a reload and on other pages', async ({
    page,
    loginPage,
    registerPage,
    appHeader,
  }) => {
    await loginPage.goto();
    const { themeToggle } = appHeader;
    await expect(themeToggle).toHaveAccessibleName('Switch to dark theme');
    await expect(themeToggle).toHaveAttribute('aria-pressed', 'false');

    await themeToggle.click();
    await expect(themeToggle).toHaveAccessibleName('Switch to light theme');
    await expect(themeToggle).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(loginPage.heading).toBeVisible();
    await expect(themeToggle).toHaveAccessibleName('Switch to light theme');
    await expect(themeToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(appHeader.root).toHaveAttribute('data-theme', 'dark');

    await registerPage.goto();
    await expect(registerPage.heading).toBeVisible();
    await expect(themeToggle).toHaveAccessibleName('Switch to light theme');
    await expect(appHeader.root).toHaveAttribute('data-theme', 'dark');
  });

  test('shows the signed-in user and logs out from the user detail page', async ({
    page,
    loginPage,
    usersPage,
    userDetailPage,
    appHeader,
    testData,
  }) => {
    const credentials = getLoginCredentials();
    if (!credentials) {
      test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this authenticated test');
      return;
    }
    await loginPage.goto();
    await loginPage.login(credentials.username, credentials.password);
    await expect(usersPage.heading).toBeVisible();

    await userDetailPage.goto(testData.deleteProtectedUserId);
    await expect(userDetailPage.getHeading(testData.protectedUserName)).toBeVisible();
    await expect(appHeader.currentUserName).toHaveText(credentials.username);
    await expect(usersPage.currentUserAccess).toHaveText('Admin');

    await usersPage.logout();

    await expect(page).toHaveURL(/\/index\.html\?reason=signed-out$/);
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.notice).toHaveText("You've signed out.");
  });

  test.fixme('shows the signed-in user and logs out from the inbox page', async () => {
    // The inbox header (app/public/mail.html) has no signed-in user and no log out button: the
    // inbox works without signing in and shows the browser's workspace mail, so there is nothing
    // to check until the app adds them.
  });
});
