import { createUniqueUserData } from '../data/factories.ts';
import { getLoginCredentials } from '../utils/environment.ts';
import { expect, signedOutState, test } from './fixtures.ts';

/** Authenticated UI scenarios for browsing and managing users. */
test.describe('Users screen', { tag: '@users' }, () => {
  test(
    'shows the users table and management controls',
    { tag: '@smoke' },
    async ({ authenticatedUsersPage: usersPage }) => {
      await expect(usersPage.heading).toBeVisible();
      await expect(usersPage.searchInput).toBeVisible();
      await expect(usersPage.addUserButton).toBeVisible();
      await expect(usersPage.refreshUsersButton).toBeVisible();
      await expect(usersPage.resetDataButton).toBeVisible();
      await expect(usersPage.logoutButton).toBeVisible();
      await expect(usersPage.usersTable).toBeVisible();
      // The first column holds the select-all checkbox and has no text.
      await expect(usersPage.columnHeaders).toHaveText([
        '',
        'User',
        'Role',
        'Status',
        'Experience',
        'Username',
        'Actions',
      ]);
    },
  );

  test(
    'filters users by part of a name',
    { annotation: { type: 'requirement', description: 'REQ-001' } },
    async ({ authenticatedUsersPage: usersPage, testData }) => {
      const partialName = testData.searches.janeByPartialName;
      const nameMatcher = new RegExp(partialName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();
      const unfilteredCount = await usersPage.userRows.count();

      await usersPage.searchFor(partialName);

      await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();
      const filteredCount = await usersPage.userRows.count();
      expect(filteredCount).toBeLessThan(unfilteredCount);
      await expect(usersPage.userNameLinks).toHaveText(
        Array.from({ length: filteredCount }, () => nameMatcher),
      );
    },
  );

  test(
    'filters users by email without case sensitivity',
    { annotation: { type: 'requirement', description: 'REQ-001' } },
    async ({ authenticatedUsersPage: usersPage, testData }) => {
      await usersPage.searchFor(testData.searches.janeByEmailCaseInsensitive);

      await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();
      await expect(usersPage.userRows).toHaveCount(1);
    },
  );

  test(
    'shows an API-created user in the users list',
    { tag: '@test-data' },
    async ({ authenticatedUsersPage: usersPage, apiTestUser }) => {
      await usersPage.refreshUsersButton.click();
      await usersPage.searchFor(apiTestUser.email);

      await expect(usersPage.getUserRow(apiTestUser.name)).toBeVisible();
    },
  );

  test(
    'shows no rows for an unmatched search and restores results when cleared',
    { annotation: { type: 'requirement', description: 'REQ-001' } },
    async ({ authenticatedUsersPage: usersPage, testData }) => {
      await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();
      const unfilteredCount = await usersPage.userRows.count();

      await usersPage.searchFor(testData.searches.noResults);
      await expect(usersPage.userRows).toHaveCount(0);

      await usersPage.searchFor('');
      await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();
      await expect(usersPage.userRows).toHaveCount(unfilteredCount);
    },
  );

  test('opens the add-user form and can cancel without changes', async ({
    authenticatedUsersPage: usersPage,
    testData,
  }) => {
    await usersPage.openAddUserDialog();

    await expect(usersPage.addUserDialog).toBeVisible();
    await expect(usersPage.nameInput).toBeVisible();
    await expect(usersPage.emailInput).toBeVisible();
    await expect(usersPage.usernameInput).toBeVisible();
    await expect(usersPage.passwordInput).toBeVisible();
    await expect(usersPage.saveUserButton).toBeVisible();

    await usersPage.nameInput.fill(testData.newUser.name);
    await expect(usersPage.nameInput).toHaveValue(testData.newUser.name);
    await usersPage.cancelUserDialog();

    await expect(usersPage.addUserDialog).toBeHidden();
    await expect(usersPage.getUserRow(testData.newUser.name)).toHaveCount(0);
  });

  test(
    'shows validation when saving the add-user form empty',
    { tag: '@validation' },
    async ({ authenticatedUsersPage: usersPage }) => {
      await usersPage.openAddUserDialog();
      await usersPage.saveUserButton.click();

      for (const message of [
        'Name is required.',
        'Email is required.',
        'Username is required.',
        'Password is required.',
        'Choose a role.',
        'Choose a country.',
        'Enter a date of birth.',
        'Choose at least one skill.',
      ]) {
        await expect(usersPage.getFieldError(message)).toBeVisible();
      }
      await expect(usersPage.nameInput).toBeFocused();
      await expect(usersPage.addUserDialog).toBeVisible();
      await usersPage.cancelUserDialog();
    },
  );

  test('opens the edit-user form with the user existing values', async ({
    authenticatedUsersPage: usersPage,
    testData,
  }) => {
    const jane = testData.existingUsers.jane;
    await usersPage.searchFor(jane.name);

    const janeRow = usersPage.getUserRow(jane.name);
    await expect(janeRow).toHaveCount(1);
    await usersPage.openEditUserDialog(janeRow);

    await expect(usersPage.editUserDialog).toBeVisible();
    await expect(usersPage.nameInput).toHaveValue(jane.name);
    await expect(usersPage.emailInput).toHaveValue(jane.email);
    await expect(usersPage.usernameInput).toHaveValue(jane.username);
    // Passwords are never sent to the browser; a blank one keeps the current password.
    await expect(usersPage.passwordInput).toHaveValue('');
  });

  /**
   * These tests start signed out, each in its own workspace. Logout revokes the session on the
   * server, so the logout test signs in with its own session: logging out of the shared signed-in
   * state would revoke the session every other UI test uses.
   */
  test.describe('when signed out', () => {
    test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

    test('sends a visitor without a session to the login page', async ({ page, loginPage }) => {
      await page.goto('/usersPage.html');

      await expect(page).toHaveURL(/\/index\.html$/);
      await expect(loginPage.heading).toBeVisible();
    });

    test('logs out, returns to the login form, and revokes the session', async ({
      page,
      request,
      loginPage,
      usersPage,
    }) => {
      const credentials = getLoginCredentials();
      if (!credentials) {
        test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this authenticated test');
        return;
      }
      await loginPage.goto();
      await loginPage.login(credentials.username, credentials.password);
      await expect(usersPage.heading).toBeVisible();
      // The session key is the HttpOnly "session" cookie, which also works as an x-api-key.
      const sessionKey = (await page.context().cookies()).find(
        (cookie) => cookie.name === 'session',
      )?.value;
      expect(sessionKey).toBeTruthy();

      await usersPage.logout();

      await expect(page).toHaveURL(/\/index\.html\?reason=signed-out$/);
      await expect(loginPage.heading).toBeVisible();
      await expect(loginPage.notice).toHaveText("You've signed out.");
      const response = await request.get('/api/users', { headers: { 'x-api-key': sessionKey! } });
      expect(response.status()).toBe(401);
    });
  });

  /** The users screen's behaviour when the users API fails, simulated with network mocks. */
  test.describe('when the users API fails', { tag: '@mocked' }, () => {
    test('shows a load error when the users request fails at the network level', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      await expect(usersPage.getUserRow(testData.existingUsers.jane.name)).toBeVisible();
      // Aborting the request is used instead of context.setOffline(), which Firefox ignores for loopback hosts.
      await usersApiMock.abort('list', 'GET', 'internetdisconnected');

      await usersPage.refreshUsersButton.click();

      await expect(usersPage.loadFailedMessage).toBeVisible();
      await expect(usersPage.usersTable).toBeHidden();
    });

    test('shows a load error when the users API returns a server error page', async ({
      page,
      authenticatedUsersPage: usersPage,
      usersApiMock,
    }) => {
      await usersApiMock.fulfill('list', 'GET', {
        status: 500,
        contentType: 'text/html',
        body: '<h1>Internal Server Error</h1>',
      });

      await usersPage.refreshUsersButton.click();

      await expect(usersPage.loadFailedMessage).toBeVisible();
      await expect(page.getByText('Request failed (500)', { exact: true })).toBeVisible();
    });

    test('returns to the login page with a notice when the session has expired', async ({
      page,
      loginPage,
      authenticatedUsersPage: usersPage,
      usersApiMock,
    }) => {
      const expired = 'Your session has expired. Sign in again.';
      await usersApiMock.fulfill('list', 'GET', {
        status: 401,
        json: { code: 'SESSION_EXPIRED', message: expired },
      });

      await usersPage.refreshUsersButton.click();

      await expect(page).toHaveURL(/\/index\.html\?reason=expired$/);
      await expect(loginPage.heading).toBeVisible();
      await expect(loginPage.notice).toHaveText(expired);
    });

    test('shows an empty-state message when the API returns no users', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
    }) => {
      await usersApiMock.fulfill('list', 'GET', { status: 204 });

      await usersPage.refreshUsersButton.click();

      await expect(usersPage.noUsersMessage).toBeVisible();
    });

    test('shows an empty-state message when the API returns an empty list', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
    }) => {
      await usersApiMock.respondWithUsers([]);

      await usersPage.refreshUsersButton.click();

      await expect(usersPage.noUsersMessage).toBeVisible();
    });

    test('keeps the add-user dialog open and shows the server rejection message', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const user = createUniqueUserData(testData.newUser);
      const rejection = `Email ${user.email} already exists`;
      await usersApiMock.fulfill('list', 'POST', { status: 400, json: { message: rejection } });

      await usersPage.openAddUserDialog();
      await usersPage.fillAddUserForm(user, testData.newUserProfile);
      await usersPage.saveUserButton.click();

      await expect(usersPage.userFormError).toHaveText(rejection);
      await expect(usersPage.addUserDialog).toBeVisible();
    });

    test('keeps the add-user dialog open with an error when saving fails at the network level', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const user = createUniqueUserData(testData.newUser);
      await usersApiMock.abort('list', 'POST');

      await usersPage.openAddUserDialog();
      await usersPage.fillAddUserForm(user, testData.newUserProfile);
      await usersPage.saveUserButton.click();

      // The app shows the browser's own network error text, which differs between browsers.
      await expect(usersPage.userFormError).toBeVisible();
      await expect(usersPage.userFormError).not.toBeEmpty();
      await expect(usersPage.addUserDialog).toBeVisible();
      await expect(usersPage.getUserRow(user.name)).toHaveCount(0);
    });
  });

  /**
   * Row actions and loading behaviour against mocked users. The mocked users have IDs no real
   * record uses, so a request that escapes its mock cannot change seeded data.
   */
  test.describe('with mocked users', { tag: '@mocked' }, () => {
    test.beforeEach(async ({ authenticatedUsersPage: usersPage, usersApiMock, testData }) => {
      const { admin, alice, bob } = testData.mockUsers;
      await usersApiMock.respondWithUsers([admin, alice, bob]);
      await usersPage.refreshUsersButton.click();
      await expect(usersPage.getUserRowById(alice.id)).toBeVisible();
    });

    test('lists exactly the users the API returns, except the admin account', async ({
      authenticatedUsersPage: usersPage,
      testData,
    }) => {
      const { admin, alice, bob } = testData.mockUsers;

      await expect(usersPage.userNameLinks).toHaveText([alice.name, bob.name]);
      await expect(usersPage.getUserRowById(admin.id)).toHaveCount(0);
    });

    test('shows loading placeholders and no users until a slow users response arrives', async ({
      page,
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const { alice, bob } = testData.mockUsers;
      const usersRequest = await usersApiMock.hold('list', 'GET');

      await page.reload();
      await usersRequest.received;
      await expect(usersPage.heading).toBeVisible();
      await expect(usersPage.loadingBar).toBeVisible();
      await expect(usersPage.loadingRows.first()).toBeVisible();
      await expect(usersPage.userRows).toHaveCount(0);

      await usersRequest.release({ status: 200, json: [alice, bob] });

      await expect(usersPage.userRows).toHaveCount(2);
      await expect(usersPage.loadingBar).toBeHidden();
      await expect(usersPage.loadingRows).toHaveCount(0);
    });

    test('disables save while an edit is in flight, then shows the saved values', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      const updated = { ...alice, name: `${alice.name} Updated` };
      const row = usersPage.getUserRowById(alice.id);
      const updateRequest = await usersApiMock.hold('user', 'PUT');

      await usersPage.openEditUserDialog(row);
      await usersPage.nameInput.fill(updated.name);
      await usersPage.saveUserButton.click();

      const request = await updateRequest.received;
      const body = request.postDataJSON();
      expect(body).toMatchObject({
        name: updated.name,
        email: alice.email,
        username: alice.username,
      });
      // A blank password on the edit form keeps the current one, so none is sent.
      expect(body).not.toHaveProperty('password');
      await expect(usersPage.saveUserButton).toBeDisabled();

      await updateRequest.release({ status: 200, json: updated });

      await expect(usersPage.editUserDialog).toBeHidden();
      await expect(row.getByRole('link', { name: updated.name, exact: true })).toBeVisible();
      await expect(usersPage.getToast(`Saved changes to ${updated.name}`)).toBeVisible();
    });

    test('keeps the edit dialog open and shows the server message when an edit is rejected', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const { alice, bob } = testData.mockUsers;
      const rejection = `Email ${bob.email} already exists`;
      await usersApiMock.fulfill('user', 'PUT', { status: 400, json: { message: rejection } });
      const row = usersPage.getUserRowById(alice.id);

      await usersPage.openEditUserDialog(row);
      await usersPage.emailInput.fill(bob.email);
      await usersPage.saveUserButton.click();

      await expect(usersPage.userFormError).toHaveText(rejection);
      await expect(usersPage.editUserDialog).toBeVisible();
    });

    test('keeps the edit dialog open with an error when an edit fails at the network level', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      await usersApiMock.abort('user', 'PUT');
      const row = usersPage.getUserRowById(testData.mockUsers.alice.id);

      await usersPage.openEditUserDialog(row);
      await usersPage.saveUserButton.click();

      // The app shows the browser's own network error text, which differs between browsers.
      await expect(usersPage.userFormError).toBeVisible();
      await expect(usersPage.userFormError).not.toBeEmpty();
      await expect(usersPage.editUserDialog).toBeVisible();
    });

    test('does not show user IDs in the table', async ({
      authenticatedUsersPage: usersPage,
      testData,
    }) => {
      const { alice, bob } = testData.mockUsers;

      await expect(usersPage.userNameLinks).toHaveText([alice.name, bob.name]);
      for (const { id } of [alice, bob]) {
        await expect(usersPage.usersTable.getByRole('cell', { name: String(id) })).toHaveCount(0);
      }
    });

    test('asks for confirmation naming the user before deleting', async ({
      authenticatedUsersPage: usersPage,
      testData,
    }) => {
      const { alice } = testData.mockUsers;

      await usersPage.getRowButton(usersPage.getUserRowById(alice.id), 'Delete').click();

      await expect(usersPage.deleteUserDialog).toBeVisible();
      await expect(usersPage.deleteUserDialog).toHaveAccessibleName(`Delete ${alice.name}?`);
      await expect(usersPage.deleteUserMessage).toHaveText(
        `${alice.name} (${alice.username}) will no longer be able to sign in. This can't be undone.`,
      );
      await expect(usersPage.cancelDeleteButton).toBeFocused();
    });

    test('keeps the row and sends no request when the delete is cancelled', async ({
      page,
      authenticatedUsersPage: usersPage,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      const deleteRequests: string[] = [];
      page.on('request', (request) => {
        if (request.method() === 'DELETE') deleteRequests.push(request.url());
      });
      const row = usersPage.getUserRowById(alice.id);

      await usersPage.getRowButton(row, 'Delete').click();
      await usersPage.cancelDeleteButton.click();

      await expect(usersPage.deleteUserDialog).toBeHidden();
      await expect(row).toBeVisible();
      expect(deleteRequests).toEqual([]);
    });

    test('removes a row once the API confirms the delete', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const { alice, bob } = testData.mockUsers;
      await usersApiMock.fulfill('user', 'DELETE', { status: 204 });

      await usersPage.deleteRow(usersPage.getUserRowById(alice.id));

      await expect(usersPage.deleteUserDialog).toBeHidden();
      await expect(usersPage.getUserRowById(alice.id)).toHaveCount(0);
      await expect(usersPage.getUserRowById(bob.id)).toBeVisible();
      await expect(usersPage.userNameLinks).toHaveText([bob.name]);
      await expect(usersPage.getToast(`Deleted ${alice.name}`)).toBeVisible();
    });

    test('keeps a row and shows the server message when a delete is refused', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      const refusal = `User with id ${alice.id} is restricted from deleting`;
      await usersApiMock.fulfill('user', 'DELETE', { status: 403, json: { message: refusal } });
      const row = usersPage.getUserRowById(alice.id);

      await usersPage.deleteRow(row);

      await expect(usersPage.errorToasts.filter({ hasText: refusal })).toBeVisible();
      await expect(row).toBeVisible();
    });

    test('keeps a row and shows an error when a delete fails at the network level', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      await usersApiMock.abort('user', 'DELETE');
      const row = usersPage.getUserRowById(testData.mockUsers.alice.id);

      await usersPage.deleteRow(row);

      await expect(usersPage.errorToasts).toBeVisible();
      await expect(row).toBeVisible();
    });

    test('keeps the data and sends no request when a data reset is cancelled', async ({
      page,
      authenticatedUsersPage: usersPage,
      testData,
    }) => {
      const resetRequests: string[] = [];
      page.on('request', (request) => {
        if (new URL(request.url()).pathname === '/api/users/reset-data') {
          resetRequests.push(request.url());
        }
      });

      await usersPage.resetDataButton.click();
      await expect(usersPage.resetDataDialog).toBeVisible();
      await usersPage.resetDataDialog.getByRole('button', { name: 'Cancel' }).click();

      await expect(usersPage.resetDataDialog).toBeHidden();
      await expect(usersPage.getUserRowById(testData.mockUsers.alice.id)).toBeVisible();
      expect(resetRequests).toEqual([]);
    });

    // The reset-data mock must answer before the request reaches the app: a real reset deletes
    // users that tests running in parallel in the same workspace depend on.
    test('reloads the users list after a data reset succeeds', async ({
      page,
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      await usersApiMock.fulfill('resetData', 'PUT', {
        status: 200,
        json: { message: 'Data has been reset from backup.' },
      });
      await usersApiMock.respondWithUsers([alice]);
      const reloadRequest = page.waitForRequest(
        (request) => request.method() === 'GET' && new URL(request.url()).pathname === '/api/users',
      );

      await usersPage.resetData();

      await reloadRequest;
      await expect(usersPage.userRows).toHaveCount(1);
      await expect(usersPage.getUserRowById(alice.id)).toBeVisible();
      await expect(usersPage.getToast('Data reset to the sample users')).toBeVisible();
    });

    test('shows an error when a data reset returns a server error', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
    }) => {
      const failure = 'Failed to reset data.';
      await usersApiMock.fulfill('resetData', 'PUT', {
        status: 500,
        json: { message: failure, error: 'ENOENT: data-backup.json not found' },
      });

      await usersPage.resetData();

      await expect(usersPage.errorToasts.filter({ hasText: failure })).toBeVisible();
    });

    test('shows an error when a data reset fails at the network level', async ({
      authenticatedUsersPage: usersPage,
      usersApiMock,
      testData,
    }) => {
      await usersApiMock.abort('resetData', 'PUT');

      await usersPage.resetData();

      await expect(usersPage.errorToasts).toBeVisible();
      await expect(usersPage.getUserRowById(testData.mockUsers.alice.id)).toBeVisible();
    });
  });
});
