import type { Page, Response } from '@playwright/test';
import { delayAppliedHeader } from '../api/utils/timing-api-client.ts';
import { createUniqueUserData } from '../data/factories.ts';
import { assertTestDataTargetIsSafe } from '../utils/environment.ts';
import { expect, signedInOwnWorkspaceState, test } from './fixtures.ts';

/** Waits for the users page's next `GET /api/users` response. */
function nextUsersListResponse(page: Page): Promise<Response> {
  return page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/users' && response.request().method() === 'GET',
  );
}

/** The message the API returns for a delay it cannot apply. */
const invalidDelayMessage =
  'delay must be milliseconds from 0 to 30000, or a range such as 500-3000';

/** How the users page behaves while API responses are slow, failing, or saved settings change. */
test.describe('Slow and flaky responses', { tag: '@timing' }, () => {
  // Timing settings apply to a whole workspace, so every test signs in to a workspace of its own.
  test.use({
    storageState: async ({ playwright, baseURL }, use) =>
      use(await signedInOwnWorkspaceState(playwright, baseURL)),
  });

  test('saving a delay shows the network indicator and loading placeholders', async ({
    page,
    authenticatedUsersPage: usersPage,
    networkSettings,
    timingApi,
  }) => {
    await expect(usersPage.userRows.first()).toBeVisible();
    await expect(networkSettings.indicator).toBeHidden();
    await expect(networkSettings.networkButton).toHaveAccessibleName('Network settings');

    await networkSettings.saveDelay('0.5 s');

    await expect(usersPage.getToast('Network settings saved')).toBeVisible();
    await expect(networkSettings.dialog).toBeHidden();
    await expect(networkSettings.indicator).toHaveText('Slow');
    await expect(networkSettings.networkButton).toHaveAccessibleName('Network settings: Slow');
    await expect(timingApi.getTiming()).resolves.toMatchObject({ delay: '500', chaos: 0 });

    await test.step('a first load shows placeholder rows until the slow response arrives', async () => {
      const usersResponse = nextUsersListResponse(page);
      await page.reload();

      await expect(usersPage.loadingRows.first()).toBeVisible();
      await expect(usersPage.loadingBar).toBeVisible();
      await expect(usersPage.userRows).toHaveCount(0);
      expect((await usersResponse).headers()[delayAppliedHeader]).toBe('500');
      await expect(usersPage.userRows.first()).toBeVisible();
      await expect(usersPage.loadingRows).toHaveCount(0);
      await expect(usersPage.loadingBar).toBeHidden();
      await expect(networkSettings.indicator).toHaveText('Slow');
    });

    await test.step('a refresh keeps the rows under a progress bar', async () => {
      const usersResponse = nextUsersListResponse(page);
      await usersPage.refreshUsersButton.click();

      await expect(usersPage.loadingBar).toBeVisible();
      await expect(usersPage.refreshUsersButton).toBeDisabled();
      await expect(usersPage.userRows.first()).toBeVisible();
      expect((await usersResponse).headers()[delayAppliedHeader]).toBe('500');
      await expect(usersPage.loadingBar).toBeHidden();
      await expect(usersPage.refreshUsersButton).toBeEnabled();
    });
  });

  test('save stays disabled until a slow username check finishes', async ({
    authenticatedUsersPage: usersPage,
    usersApiMock,
    testData,
  }) => {
    const { username } = createUniqueUserData(testData.newUser);
    await usersPage.openAddUserDialog();
    await expect(usersPage.saveUserButton).toBeEnabled();
    const usernameCheck = await usersApiMock.hold('usernameAvailable', 'GET');

    await usersPage.usernameInput.fill(username);

    const request = await usernameCheck.received;
    expect(new URL(request.url()).searchParams.get('username')).toBe(username);
    await expect(usersPage.usernameStatus).toHaveText('Checking availability…');
    await expect(usersPage.saveUserButton).toBeDisabled();

    await usernameCheck.release();

    await expect(usersPage.usernameStatus).toHaveText(`${username} is available`);
    await expect(usersPage.saveUserButton).toBeEnabled();
  });

  test(
    'the network dialog validates and closes',
    { tag: ['@validation', '@mocked'] },
    async ({ authenticatedUsersPage: usersPage, networkSettings, timingApiMock, timingApi }) => {
      await expect(usersPage.heading).toBeVisible();
      await networkSettings.open();

      await expect(networkSettings.dialog).toBeVisible();
      await expect(networkSettings.delaySelect).toBeFocused();
      await expect(networkSettings.delaySelect.getByRole('option')).toHaveText([
        'None',
        '0.5 s',
        '1 s',
        '3 s',
        'Random, 0.5–3 s',
      ]);
      await expect(networkSettings.delaySelect).toHaveValue('');
      await expect(networkSettings.chaosSwitch).not.toBeChecked();
      await expect(networkSettings.error).toBeHidden();

      await test.step('a rejected save shows the server message and keeps the dialog open', async () => {
        // The select offers only valid delays, so the server's rejection is mocked.
        await timingApiMock.fulfill('timing', 'PUT', {
          status: 400,
          json: { field: 'delay', message: invalidDelayMessage },
        });
        await networkSettings.delaySelect.selectOption({ label: '1 s' });
        await networkSettings.saveButton.click();

        await expect(networkSettings.error).toHaveText(invalidDelayMessage);
        await expect(networkSettings.dialog).toBeVisible();
        await expect(networkSettings.saveButton).toBeEnabled();
        await expect(networkSettings.indicator).toBeHidden();
      });

      await test.step('Cancel closes the dialog without saving', async () => {
        await networkSettings.cancelButton.click();

        await expect(networkSettings.dialog).toBeHidden();
        await expect(timingApi.getTiming()).resolves.toMatchObject({ delay: null, chaos: 0 });
      });

      await test.step('reopening clears the error; Close and Escape close the dialog', async () => {
        await networkSettings.open();
        await expect(networkSettings.error).toBeHidden();
        await expect(networkSettings.delaySelect).toHaveValue('');
        await networkSettings.closeButton.click();
        await expect(networkSettings.dialog).toBeHidden();

        await networkSettings.open();
        await expect(networkSettings.dialog).toBeVisible();
        await networkSettings.dialog.press('Escape');
        await expect(networkSettings.dialog).toBeHidden();
      });
    },
  );

  test('a chaos rate of 1 shows a load error state', async ({
    page,
    usersPage,
    networkSettings,
    timingApi,
  }) => {
    // Every API call in the workspace now fails with a simulated server error.
    await expect(timingApi.setTiming({ chaos: 1 })).resolves.toMatchObject({ chaos: 1 });

    await page.goto('/usersPage.html');

    await expect(usersPage.loadFailedMessage).toBeVisible();
    await expect(
      usersPage.getLoadErrorText('Chaos mode: simulated server error. Try again.'),
    ).toBeVisible();
    await expect(usersPage.tryAgainButton).toBeVisible();
    await expect(usersPage.userRows).toHaveCount(0);
    await expect(networkSettings.indicator).toHaveText('Chaos');
    await expect(networkSettings.networkButton).toHaveAccessibleName('Network settings: Chaos');

    await test.step('Try again loads the users once chaos mode is off', async () => {
      await timingApi.turnOff();
      await usersPage.tryAgainButton.click();

      await expect(usersPage.userRows.first()).toBeVisible();
      await expect(usersPage.loadFailedMessage).toBeHidden();
    });
  });

  test(
    'save is disabled and spinning during a slow save',
    { tag: '@test-data' },
    async ({ baseURL, authenticatedUsersPage: usersPage, usersApiMock, usersApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const user = createUniqueUserData(testData.newUser);

      try {
        await usersPage.openAddUserDialog();
        await usersPage.fillAddUserForm(user, testData.newUserProfile);
        // Save waits for the username check before it can be used.
        await expect(usersPage.saveUserButton).toBeEnabled();
        const createRequest = await usersApiMock.hold('list', 'POST');

        await usersPage.saveUserButton.click();

        await createRequest.received;
        await expect(usersPage.saveUserButton).toBeDisabled();
        // The spinner is drawn by CSS; aria-busy is how the app exposes it.
        await expect(usersPage.saveUserButton).toHaveAttribute('aria-busy', 'true');
        await expect(usersPage.addUserDialog).toBeVisible();

        await createRequest.release();

        await expect(usersPage.getToast(`Added ${user.name}`)).toBeVisible();
        await expect(usersPage.addUserDialog).toBeHidden();
      } finally {
        await usersApi.deleteUsersByEmail([user.email]);
      }
    },
  );

  test('toasts dismiss themselves after about 4 seconds, without fixed sleeps', async ({
    page,
    usersPage,
    networkSettings,
  }) => {
    // A controllable clock lets the test move past the toast's timer instead of waiting for it.
    await page.clock.install();
    await page.goto('/usersPage.html');
    await expect(usersPage.heading).toBeVisible();

    await networkSettings.saveDelay('None');

    const toast = usersPage.getToast('Network back to normal');
    await expect(toast).toBeVisible();
    await page.clock.runFor(3_500);
    await expect(toast).toBeVisible();
    // Past the 4 second timer and the toast's short exit animation.
    await page.clock.runFor(1_000);
    await expect(toast).toBeHidden();
  });

  test('turning the delay off removes the indicator', async ({
    page,
    usersPage,
    networkSettings,
    timingApi,
  }) => {
    await timingApi.setTiming({ delay: 300 });
    await page.goto('/usersPage.html');
    // Let the first, slowed-down load finish so it is not taken for the reload's response below.
    await expect(usersPage.userRows.first()).toBeVisible();
    await expect(networkSettings.indicator).toHaveText('Slow');
    await expect(networkSettings.networkButton).toHaveAccessibleName('Network settings: Slow');

    await networkSettings.open();
    // A delay saved through the API that the dialog does not offer is added as its own option.
    await expect(networkSettings.delaySelect).toHaveValue('300');
    await expect(networkSettings.delaySelect.getByRole('option', { selected: true })).toHaveText(
      '300 ms (set through the API)',
    );
    await networkSettings.delaySelect.selectOption({ label: 'None' });
    await networkSettings.saveButton.click();

    await expect(usersPage.getToast('Network back to normal')).toBeVisible();
    await expect(networkSettings.dialog).toBeHidden();
    await expect(networkSettings.indicator).toBeHidden();
    await expect(networkSettings.networkButton).toHaveAccessibleName('Network settings');
    await expect(timingApi.getTiming()).resolves.toMatchObject({ delay: null, chaos: 0 });

    // Checked with a fresh API call: a browser reload revalidates the cached list (304), and the
    // cached response keeps the old X-Delay-Applied header.
    const usersResponse = await timingApi.getWithDelay('/api/users');
    expect(usersResponse.headers()).not.toHaveProperty(delayAppliedHeader);
    await page.reload();
    await expect(usersPage.userRows.first()).toBeVisible();
    await expect(networkSettings.indicator).toBeHidden();
  });
});
