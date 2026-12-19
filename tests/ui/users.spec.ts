import { createUniqueUserData } from '../data/factories.ts';
import { sampleUsers } from '../data/users.ts';
import { buildImportCsv, exportColumns, parseCsv } from '../utils/csv.ts';
import { downloadFrom, readDownload } from '../utils/download.ts';
import { assertTestDataTargetIsSafe, getLoginCredentials } from '../utils/environment.ts';
import { expect, signedOutState, test } from './fixtures.ts';

/** A valid 1x1 PNG, held in memory, to upload as an avatar. */
const pngAvatarFile = {
  name: 'avatar.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  ),
};

/** Sorts names the way the users table does: case-insensitive, numbers by value. */
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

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

  /** List controls, selection, export, import and bulk delete; each test has its own workspace. */
  test.describe('list, export and import', () => {
    // Each test signs in to its own workspace, which starts with the sample users.
    test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) });

    test.describe('list controls', () => {
      test('sorts by a column ascending, descending and back, with sort= in the URL and aria-sort', async ({
        page,
        isolatedUsersPage: usersPage,
      }) => {
        const defaultOrder = [...sampleUsers.namesInDefaultOrder];
        const ascending = [...defaultOrder].sort(collator.compare);
        const header = usersPage.getColumnHeader('User');
        await expect(usersPage.userNameLinks).toHaveText(defaultOrder);
        await expect(header).toHaveAttribute('aria-sort', 'none');

        await usersPage.getSortButton('User').click();
        await expect(page).toHaveURL(/[?&]sort=name(&|$)/);
        await expect(header).toHaveAttribute('aria-sort', 'ascending');
        await expect(usersPage.userNameLinks).toHaveText(ascending);

        await usersPage.getSortButton('User').click();
        await expect(page).toHaveURL(/[?&]sort=-name(&|$)/);
        await expect(header).toHaveAttribute('aria-sort', 'descending');
        await expect(usersPage.userNameLinks).toHaveText([...ascending].reverse());

        await usersPage.getSortButton('User').click();
        await expect(page).not.toHaveURL(/[?&]sort=/);
        await expect(header).toHaveAttribute('aria-sort', 'none');
        await expect(usersPage.userNameLinks).toHaveText(defaultOrder);
      });

      test('filters by role', async ({ page, isolatedUsersPage: usersPage }) => {
        await usersPage.roleFilter.selectOption({ label: 'QA engineer' });

        await expect(page).toHaveURL(/[?&]role=qa-engineer(&|$)/);
        await expect(usersPage.userNameLinks).toHaveText([...sampleUsers.qaEngineerNames]);
        await expect(
          usersPage.usersTable.getByRole('cell', { name: 'QA engineer', exact: true }),
        ).toHaveCount(sampleUsers.qaEngineerNames.length);
        await expect(usersPage.clearFiltersButton).toBeVisible();

        await usersPage.roleFilter.selectOption({ label: 'All roles' });

        await expect(page).not.toHaveURL(/[?&]role=/);
        await expect(usersPage.userNameLinks).toHaveText([...sampleUsers.namesInDefaultOrder]);
      });

      test('filters by status', async ({ page, isolatedUsersPage: usersPage }) => {
        await usersPage.statusFilter.selectOption({ label: 'Suspended' });
        await expect(page).toHaveURL(/[?&]status=suspended(&|$)/);
        await expect(usersPage.userNameLinks).toHaveText([sampleUsers.vladimir.name]);

        await usersPage.statusFilter.selectOption({ label: 'Invited' });
        await expect(page).toHaveURL(/[?&]status=invited(&|$)/);
        await expect(usersPage.userNameLinks).toHaveText([sampleUsers.clare.name]);
        await expect(
          usersPage.usersTable.getByRole('cell', { name: 'Invited', exact: true }),
        ).toHaveCount(1);

        await usersPage.statusFilter.selectOption({ label: 'All statuses' });
        await expect(page).not.toHaveURL(/[?&]status=/);
        await expect(usersPage.userRows).toHaveCount(sampleUsers.namesInDefaultOrder.length);
      });

      test(
        'pages with next/previous and page sizes 5, 10, 25 and 50',
        { tag: '@test-data' },
        async ({ page, isolatedUsersPage: usersPage, seedWorkspace }) => {
          // 8 listed sample users + 52 made-up ones = 60 rows.
          await seedWorkspace(52);
          await usersPage.refreshUsersButton.click();

          await expect(usersPage.paginationSummary).toHaveText('Showing 1–10 of 60');
          await expect(usersPage.userRows).toHaveCount(10);
          await expect(usersPage.rowsPerPageSelect).toHaveValue('10');
          await expect(usersPage.previousPageButton).toBeDisabled();
          await expect(usersPage.getPageButton(6)).toBeVisible();

          await usersPage.nextPageButton.click();
          await expect(usersPage.paginationSummary).toHaveText('Showing 11–20 of 60');
          await expect(page).toHaveURL(/[?&]page=2(&|$)/);
          await expect(usersPage.getPageButton(2)).toHaveAttribute('aria-current', 'page');
          await expect(usersPage.previousPageButton).toBeEnabled();

          await usersPage.previousPageButton.click();
          await expect(usersPage.paginationSummary).toHaveText('Showing 1–10 of 60');
          await expect(page).not.toHaveURL(/[?&]page=/);

          for (const size of [5, 25, 50]) {
            await usersPage.rowsPerPageSelect.selectOption(String(size));
            await expect(usersPage.userRows).toHaveCount(size);
            await expect(usersPage.paginationSummary).toHaveText(`Showing 1–${size} of 60`);
            await expect(page).toHaveURL(new RegExp(`[?&]limit=${size}(&|$)`));
          }

          await usersPage.nextPageButton.click();
          await expect(usersPage.paginationSummary).toHaveText('Showing 51–60 of 60');
          await expect(usersPage.userRows).toHaveCount(10);
          await expect(usersPage.nextPageButton).toBeDisabled();

          // A new page size starts again from page 1; the default size leaves the URL.
          await usersPage.rowsPerPageSelect.selectOption('10');
          await expect(usersPage.paginationSummary).toHaveText('Showing 1–10 of 60');
          await expect(page).not.toHaveURL(/[?&](limit|page)=/);
        },
      );

      test('selects rows and shows the bulk bar with the count and select-all states', async ({
        isolatedUsersPage: usersPage,
      }) => {
        await expect(usersPage.bulkBar).toBeHidden();
        await expect(usersPage.selectAllCheckbox).not.toBeChecked();

        await usersPage.getSelectCheckbox(sampleUsers.john.name).check();
        await expect(usersPage.bulkBar).toBeVisible();
        await expect(usersPage.selectedCount).toHaveText('1 selected');
        await expect(usersPage.selectAllCheckbox).toBeChecked({ indeterminate: true });

        await usersPage.selectAllCheckbox.check();
        await expect(usersPage.selectedCount).toHaveText(
          `${sampleUsers.selectableNames.length} selected`,
        );
        await expect(usersPage.selectAllCheckbox).toBeChecked();
        for (const name of sampleUsers.selectableNames) {
          await expect(usersPage.getSelectCheckbox(name)).toBeChecked();
        }

        await usersPage.selectAllCheckbox.uncheck();
        await expect(usersPage.bulkBar).toBeHidden();
        await expect(usersPage.getSelectCheckbox(sampleUsers.john.name)).not.toBeChecked();

        await usersPage.getSelectCheckbox(sampleUsers.jane.name).check();
        await expect(usersPage.selectedCount).toHaveText('1 selected');
        await usersPage.clearSelectionButton.click();
        await expect(usersPage.bulkBar).toBeHidden();
        await expect(usersPage.getSelectCheckbox(sampleUsers.jane.name)).not.toBeChecked();
      });

      test('combines search with filters and clears them', async ({
        page,
        isolatedUsersPage: usersPage,
      }) => {
        const { john, vladimir } = sampleUsers;
        await usersPage.roleFilter.selectOption({ label: 'Developer' });
        await expect(usersPage.userNameLinks).toHaveText([...sampleUsers.developerNames]);

        await usersPage.statusFilter.selectOption({ label: 'Active' });
        await expect(usersPage.userNameLinks).toHaveText([john.name]);

        await usersPage.searchFor('doe');
        await expect(usersPage.userNameLinks).toHaveText([john.name]);
        await expect(page).toHaveURL(/[?&]q=doe(&|$)/);
        await expect(page).toHaveURL(/[?&]role=developer(&|$)/);
        await expect(page).toHaveURL(/[?&]status=active(&|$)/);

        // "Clear" resets the role and status filters but keeps the search.
        await usersPage.clearFiltersButton.click();
        await expect(usersPage.roleFilter).toHaveValue('');
        await expect(usersPage.statusFilter).toHaveValue('');
        await expect(usersPage.clearFiltersButton).toBeHidden();
        await expect(usersPage.searchInput).toHaveValue('doe');
        await expect(usersPage.userNameLinks).toHaveText([john.name]);
        await expect(page).not.toHaveURL(/[?&](role|status)=/);

        // A search that matches nobody under the filters offers to clear everything.
        await usersPage.searchFor('rossie');
        await usersPage.statusFilter.selectOption({ label: 'Invited' });
        await expect(usersPage.noMatchingUsersMessage).toBeVisible();
        await expect(usersPage.userRows).toHaveCount(0);

        await usersPage.clearSearchAndFiltersButton.click();
        await expect(usersPage.searchInput).toHaveValue('');
        await expect(usersPage.searchInput).toBeFocused();
        await expect(usersPage.statusFilter).toHaveValue('');
        await expect(usersPage.userNameLinks).toHaveText([...sampleUsers.namesInDefaultOrder]);
        await expect(usersPage.getUserRow(vladimir.name)).toBeVisible();
        await expect(page).not.toHaveURL(/[?&](q|role|status)=/);
      });

      test('restores view state from the URL', async ({ page, isolatedUsersPage: usersPage }) => {
        await usersPage.goto('?sort=-experience&limit=5&page=2');
        await expect(usersPage.userNameLinks).toHaveText([
          ...sampleUsers.experienceDescendingPage2,
        ]);
        await expect(usersPage.getColumnHeader('Experience')).toHaveAttribute(
          'aria-sort',
          'descending',
        );
        await expect(usersPage.rowsPerPageSelect).toHaveValue('5');
        await expect(usersPage.getPageButton(2)).toHaveAttribute('aria-current', 'page');
        await expect(usersPage.paginationSummary).toHaveText('Showing 6–8 of 8');

        await usersPage.goto('?q=ross&role=developer&status=suspended');
        await expect(usersPage.userNameLinks).toHaveText([sampleUsers.vladimir.name]);
        await expect(usersPage.searchInput).toHaveValue('ross');
        await expect(usersPage.roleFilter).toHaveValue('developer');
        await expect(usersPage.statusFilter).toHaveValue('suspended');

        // Values the API would reject are dropped from the view and the URL.
        await usersPage.goto('?role=bogus&limit=7');
        await expect(usersPage.userRows).toHaveCount(sampleUsers.namesInDefaultOrder.length);
        await expect(usersPage.roleFilter).toHaveValue('');
        await expect(usersPage.rowsPerPageSelect).toHaveValue('10');
        await expect(page).toHaveURL(/\/usersPage\.html$/);
      });

      test('prunes hidden rows from the selection when a filter changes', async ({
        isolatedUsersPage: usersPage,
      }) => {
        const { john, jane } = sampleUsers;
        await usersPage.getSelectCheckbox(john.name).check();
        await usersPage.getSelectCheckbox(jane.name).check();
        await expect(usersPage.selectedCount).toHaveText('2 selected');

        await usersPage.roleFilter.selectOption({ label: 'Developer' });
        await expect(usersPage.selectedCount).toHaveText('1 selected');

        await usersPage.roleFilter.selectOption({ label: 'All roles' });
        await expect(usersPage.getSelectCheckbox(john.name)).toBeChecked();
        await expect(usersPage.getSelectCheckbox(jane.name)).not.toBeChecked();
        await expect(usersPage.selectedCount).toHaveText('1 selected');
      });

      test('leaves protected users out of the selection', async ({
        isolatedUsersPage: usersPage,
        testData,
      }) => {
        const protectedCheckbox = usersPage.getProtectedCheckbox(testData.protectedUserName);
        await expect(protectedCheckbox).toBeDisabled();
        await expect(usersPage.getSelectCheckbox(testData.protectedUserName)).toHaveCount(0);

        await usersPage.selectAllCheckbox.check();

        await expect(usersPage.selectAllCheckbox).toBeChecked();
        await expect(usersPage.selectedCount).toHaveText(
          `${sampleUsers.selectableNames.length} selected`,
        );
        await expect(protectedCheckbox).not.toBeChecked();
      });

      test(
        'loads 10 more users per scroll in ?view=scroll until the end marker',
        { tag: '@test-data' },
        async ({ page, isolatedUsersPage: usersPage, seedWorkspace }) => {
          // 8 listed sample users + 22 made-up ones = 30 rows, at least three batches.
          await seedWorkspace(22);
          await usersPage.refreshUsersButton.click();
          await expect(usersPage.paginationSummary).toHaveText('Showing 1–10 of 30');
          const batchRequests: URL[] = [];
          page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.pathname === '/api/users' && url.searchParams.has('limit')) {
              batchRequests.push(url);
            }
          });

          await usersPage.scrollViewButton.click();
          await expect(page).toHaveURL(/[?&]view=scroll(&|$)/);
          await expect(usersPage.scrollViewButton).toHaveAttribute('aria-pressed', 'true');
          await expect(usersPage.rowsPerPageSelect).toBeHidden();
          await expect(usersPage.pagination).toBeHidden();
          await expect(usersPage.userRows.first()).toBeVisible();

          // Bringing the bottom of the list into view loads the next batch, until the end marker.
          await expect(async () => {
            await usersPage.paginationSummary.scrollIntoViewIfNeeded();
            await expect(usersPage.scrollEndMessage).toBeVisible({ timeout: 1_000 });
          }).toPass();

          await expect(usersPage.userRows).toHaveCount(30);
          await expect(usersPage.paginationSummary).toHaveText('Showing 1–30 of 30');
          expect(batchRequests.length).toBeGreaterThanOrEqual(3);
          for (const url of batchRequests) {
            expect(url.searchParams.get('limit')).toBe('10');
          }
          const pages = batchRequests.map((url) => Number(url.searchParams.get('page')));
          expect(pages).toEqual([...pages].sort((a, b) => a - b));
          expect(Math.max(...pages)).toBeGreaterThanOrEqual(3);
        },
      );

      test(
        'shows a retry control when a scroll load fails',
        { tag: '@mocked' },
        async ({ isolatedUsersPage: usersPage, usersApiMock }) => {
          const batch = await usersApiMock.hold('list', 'GET');

          await usersPage.scrollViewButton.click();
          const request = new URL((await batch.received).url());
          expect(request.searchParams.get('limit')).toBe('10');
          await batch.release({ status: 500, json: { message: 'Server unavailable' } });

          await expect(usersPage.scrollErrorMessage).toHaveText(
            "Couldn't load more users: Server unavailable",
          );
          await expect(usersPage.scrollRetryButton).toBeVisible();
          await expect(usersPage.userRows).toHaveCount(0);

          // Later requests are not held, so the retry reaches the app.
          await usersPage.scrollRetryButton.click();

          await expect(usersPage.userRows).toHaveCount(sampleUsers.namesInDefaultOrder.length);
          await expect(usersPage.scrollEndMessage).toBeVisible();
          await expect(usersPage.scrollErrorMessage).toBeHidden();
        },
      );
    });

    test.describe('bulk delete', () => {
      test(
        'deletes the selected users after confirmation, covering cancel and confirm',
        { tag: '@test-data' },
        async ({ baseURL, isolatedUsersPage: usersPage, usersApi }) => {
          // The deleted sample users belong to this test's own workspace, which no other test uses.
          assertTestDataTargetIsSafe(baseURL);
          const { emmie, stevie } = sampleUsers;
          await usersPage.getSelectCheckbox(emmie.name).check();
          await usersPage.getSelectCheckbox(stevie.name).check();

          await usersPage.deleteSelectedButton.click();
          await expect(usersPage.bulkDeleteDialog).toHaveAccessibleName('Delete 2 users?');
          await expect(usersPage.bulkDeleteDialog.getByRole('paragraph')).toHaveText(
            `${emmie.name}, ${stevie.name} will no longer be able to sign in. This can't be undone.`,
          );
          await usersPage.cancelBulkDeleteButton.click();

          await expect(usersPage.bulkDeleteDialog).toBeHidden();
          await expect(usersPage.getUserRow(emmie.name)).toBeVisible();
          await expect(usersPage.getUserRow(stevie.name)).toBeVisible();
          await expect(usersPage.selectedCount).toHaveText('2 selected');

          await usersPage.deleteSelectedButton.click();
          await usersPage.confirmBulkDeleteButton.click();

          await expect(usersPage.getToast('Deleted 2 users')).toBeVisible();
          await expect(usersPage.getUserRow(emmie.name)).toHaveCount(0);
          await expect(usersPage.getUserRow(stevie.name)).toHaveCount(0);
          await expect(usersPage.bulkBar).toBeHidden();
          await expect(usersPage.userRows).toHaveCount(sampleUsers.namesInDefaultOrder.length - 2);
          expect(await usersApi.getUserStatus(emmie.id)).toBe(404);
          expect(await usersApi.getUserStatus(stevie.id)).toBe(404);
        },
      );
    });

    test.describe('export', () => {
      test('exports all users to users.csv with the "Exported N users" toast', async ({
        page,
        isolatedUsersPage: usersPage,
      }) => {
        const { download, text } = await downloadFrom(page, () => usersPage.exportButton.click());

        expect(download.suggestedFilename()).toBe('users.csv');
        expect(text.split(/\r?\n/)[0]).toBe(exportColumns.join(','));
        const records = parseCsv(text);
        // The admin account is not listed, so it is not exported from the screen either.
        expect(records.map((record) => record.name)).toEqual([...sampleUsers.namesInDefaultOrder]);
        await expect(
          usersPage.getToast(`Exported ${sampleUsers.namesInDefaultOrder.length} users`),
        ).toBeVisible();
      });

      test('exports only the selected users', async ({ page, isolatedUsersPage: usersPage }) => {
        const { john, jane } = sampleUsers;
        await usersPage.getSelectCheckbox(jane.name).check();
        await usersPage.getSelectCheckbox(john.name).check();

        const { download, text } = await downloadFrom(page, () =>
          usersPage.exportSelectedButton.click(),
        );

        expect(download.suggestedFilename()).toBe('users.csv');
        // Rows follow the table order, not the order they were selected in.
        expect(parseCsv(text).map((record) => record.name)).toEqual([john.name, jane.name]);
        await expect(usersPage.getToast('Exported 2 users')).toBeVisible();
        await expect(usersPage.selectedCount).toHaveText('2 selected');
      });
    });

    test.describe('import', () => {
      test(
        'imports a valid CSV',
        { tag: '@test-data' },
        async ({ baseURL, isolatedUsersPage: usersPage, usersApi, testData }) => {
          assertTestDataTargetIsSafe(baseURL);
          const users = [
            createUniqueUserData(testData.newUser),
            createUniqueUserData(testData.newUser),
          ];
          try {
            await usersPage.importCsv('new-users.csv', buildImportCsv(users));

            await expect(usersPage.importDialog).toBeHidden();
            await expect(usersPage.getToast('Imported 2 users')).toBeVisible();
            for (const user of users) {
              await expect(usersPage.getUserRow(user.email)).toBeVisible();
            }
            await expect(usersPage.userRows).toHaveCount(
              sampleUsers.namesInDefaultOrder.length + users.length,
            );
          } finally {
            await usersApi.deleteUsersByEmail(users.map((user) => user.email));
          }
        },
      );

      test(
        'shows row-level errors for an invalid CSV',
        { tag: ['@validation', '@test-data'] },
        async ({ baseURL, isolatedUsersPage: usersPage, usersApi, testData }) => {
          assertTestDataTargetIsSafe(baseURL);
          const valid = createUniqueUserData(testData.newUser);
          const badEmail = { ...createUniqueUserData(testData.newUser), email: 'not-an-email' };
          const takenUsername = {
            ...createUniqueUserData(testData.newUser),
            username: sampleUsers.john.username,
          };
          try {
            await usersPage.importCsv(
              'users.csv',
              buildImportCsv([valid, badEmail, takenUsername]),
            );

            // Row 1 is the header, so the second and third users are rows 3 and 4.
            await expect(usersPage.importError.getByRole('paragraph')).toHaveText(
              '2 rows have errors; no users were imported',
            );
            await expect(usersPage.importErrorRows).toHaveText([
              'Row 3: Email not-an-email is not a valid email address',
              `Row 4: Username ${sampleUsers.john.username} already exists`,
            ]);
            await expect(usersPage.importDialog).toBeVisible();
            await expect(usersPage.importSubmitButton).toBeEnabled();
            // All or nothing: the valid row was not imported either.
            expect((await usersApi.searchUsersResponse({ email: valid.email })).status()).toBe(204);
          } finally {
            await usersApi.deleteUsersByEmail([valid.email]);
          }
        },
      );

      test(
        'requires a file and rejects a non-CSV import',
        { tag: '@validation' },
        async ({ isolatedUsersPage: usersPage, testData }) => {
          await usersPage.openImportDialog();
          await expect(usersPage.importDialog).toBeVisible();
          await expect(usersPage.importSubmitButton).toBeDisabled();

          await usersPage.chooseImportFile({
            name: 'notes.txt',
            mimeType: 'text/plain',
            content: 'not a csv file',
          });
          await expect(usersPage.importError).toHaveText('Choose a .csv file.');
          await expect(usersPage.importSubmitButton).toBeDisabled();

          await usersPage.chooseImportFile({
            name: 'users.csv',
            mimeType: 'text/csv',
            content: buildImportCsv([createUniqueUserData(testData.newUser)]),
          });
          await expect(usersPage.importError).toBeHidden();
          await expect(
            usersPage.importDialog.getByText('users.csv', { exact: true }),
          ).toBeVisible();
          await expect(usersPage.importSubmitButton).toBeEnabled();

          await usersPage.importCancelButton.click();
          await expect(usersPage.importDialog).toBeHidden();
        },
      );

      test('shows the sample-CSV link and cancels the import dialog without changes', async ({
        page,
        isolatedUsersPage: usersPage,
        usersApi,
        testData,
      }) => {
        await usersPage.openImportDialog();
        await expect(page).toHaveURL(/[?&]import=1(&|$)/);
        await expect(usersPage.importSampleLink).toHaveAttribute(
          'href',
          '/samples/users-sample.csv',
        );

        const { download, text } = await downloadFrom(page, () =>
          usersPage.importSampleLink.click(),
        );
        expect(download.suggestedFilename()).toBe('users-sample.csv');
        const sample = parseCsv(text);
        expect(sample.length).toBeGreaterThan(0);
        expect(Object.keys(sample[0])).toEqual(
          expect.arrayContaining(['name', 'email', 'username', 'password']),
        );

        const user = createUniqueUserData(testData.newUser);
        await usersPage.chooseImportFile({
          name: 'users.csv',
          mimeType: 'text/csv',
          content: buildImportCsv([user]),
        });
        await usersPage.importCancelButton.click();

        await expect(usersPage.importDialog).toBeHidden();
        await expect(page).not.toHaveURL(/[?&]import=/);
        await expect(usersPage.userRows).toHaveCount(sampleUsers.namesInDefaultOrder.length);
        expect((await usersApi.searchUsersResponse({ email: user.email })).status()).toBe(204);
      });
    });
  });

  /** The bulk bar's behaviour when the bulk-delete request fails, against mocked users. */
  test.describe('Users screen', { tag: '@users' }, () => {
    test.describe('bulk delete', () => {
      test(
        'keeps rows and shows an error when bulk delete fails',
        { tag: '@mocked' },
        async ({ authenticatedUsersPage: usersPage, usersApiMock, testData }) => {
          const { admin, alice, bob } = testData.mockUsers;
          const failure = 'Could not delete users right now';
          await usersApiMock.respondWithUsers([admin, alice, bob]);
          await usersApiMock.fulfill('bulkDelete', 'POST', {
            status: 500,
            json: { message: failure },
          });
          await usersPage.refreshUsersButton.click();
          await expect(usersPage.getUserRowById(alice.id)).toBeVisible();

          await usersPage.selectAllCheckbox.check();
          await expect(usersPage.selectedCount).toHaveText('2 selected');
          await usersPage.deleteSelectedButton.click();
          await usersPage.confirmBulkDeleteButton.click();

          await expect(usersPage.errorToasts.filter({ hasText: failure })).toBeVisible();
          await expect(usersPage.getUserRowById(alice.id)).toBeVisible();
          await expect(usersPage.getUserRowById(bob.id)).toBeVisible();
          await expect(usersPage.selectedCount).toHaveText('2 selected');
          await expect(usersPage.deleteSelectedButton).toBeEnabled();
        },
      );
    });
  });

  /** The add/edit-user form in depth: every field, its validation and its controls. */
  test.describe('user form', () => {
    test(
      'saves every profile field and shows it on the detail page',
      { tag: '@test-data' },
      async ({
        page,
        baseURL,
        authenticatedUsersPage: usersPage,
        userDetailPage,
        usersApi,
        testData,
      }) => {
        assertTestDataTargetIsSafe(baseURL);
        const newUser = createUniqueUserData(testData.newUser);

        try {
          await usersPage.openAddUserDialog();
          await usersPage.fillAddUserForm(newUser, {
            role: 'QA engineer',
            country: 'Germany',
            dateOfBirth: '1994-06-15',
            status: 'Invited',
            skills: ['TypeScript', 'API testing'],
          });
          await usersPage.accessSelect.selectOption({ label: 'Admin' });
          await usersPage.twoFactorCheckbox.check();
          await usersPage.experienceSlider.fill('12');
          await usersPage.bioInput.fill('Writes end-to-end tests.');
          await usersPage.avatarInput.setInputFiles(pngAvatarFile);
          await expect(usersPage.userDialog.getByText('avatar.png', { exact: true })).toBeVisible();

          await usersPage.saveUserButton.click();
          await expect(usersPage.addUserDialog).toBeHidden();
          await expect(usersPage.getToast(`Added ${newUser.name}`)).toBeVisible();

          await usersPage.searchFor(newUser.email);
          await usersPage
            .getUserRow(newUser.name)
            .getByRole('link', { name: newUser.name })
            .click();
          await expect(page).toHaveURL(/\/users\/\d+$/);
          const expected = {
            name: newUser.name,
            email: newUser.email,
            username: newUser.username,
            status: 'Invited',
            access: 'Admin',
            'two-factor': 'On',
            role: 'QA engineer',
            country: 'Germany',
            experience: '12 years',
            bio: 'Writes end-to-end tests.',
          } as const;
          for (const [field, value] of Object.entries(expected)) {
            await expect(userDetailPage.getField(field as keyof typeof expected)).toHaveText(value);
          }
          await expect(userDetailPage.getField('dob')).toHaveText(
            /^15 June 1994 \(\d+ years old\)$/,
          );
          await expect(userDetailPage.skillChips).toHaveText(['TypeScript', 'API testing']);
          await expect(userDetailPage.avatarImage).toBeVisible();
        } finally {
          await usersApi.deleteUsersByEmail([newUser.email]);
        }
      },
    );

    test(
      'rejects invalid field values with errors under the fields',
      { tag: '@validation' },
      async ({ authenticatedUsersPage: usersPage }) => {
        await usersPage.openAddUserDialog();
        await usersPage.emailInput.fill('not-an-email');
        await usersPage.countryInput.fill('Atlantis');
        await usersPage.dateOfBirthInput.fill('2020-01-01');

        await usersPage.saveUserButton.click();

        await expect(usersPage.addUserDialog).toBeVisible();
        for (const message of [
          'Name is required.',
          'Enter a valid email address.',
          'Username is required.',
          'Password is required.',
          'Choose a role.',
          'Choose a country from the list.',
          'User must be at least 16 years old.',
          'Choose at least one skill.',
        ]) {
          await expect(usersPage.getFieldError(message)).toBeVisible();
        }
        await expect(usersPage.emailInput).toHaveAttribute('aria-invalid', 'true');
        await expect(usersPage.nameInput).toBeFocused();

        await usersPage.dateOfBirthInput.fill('1900-01-01');
        await usersPage.saveUserButton.click();
        await expect(
          usersPage.getFieldError("Date of birth can't be more than 100 years ago."),
        ).toBeVisible();
        await expect(usersPage.getFieldError('User must be at least 16 years old.')).toBeHidden();
        await expect(usersPage.addUserDialog).toBeVisible();
      },
    );

    test(
      'checks username availability and blocks save until it finishes',
      { tag: ['@mocked', '@validation'] },
      async ({ authenticatedUsersPage: usersPage, usersApiMock, testData }) => {
        const freeUser = createUniqueUserData(testData.newUser);
        const takenUser = createUniqueUserData(testData.newUser);
        const availability = await usersApiMock.hold('usernameAvailable', 'GET');

        await usersPage.openAddUserDialog();
        await usersPage.usernameInput.fill(freeUser.username);
        await availability.received;

        await expect(usersPage.usernameStatus).toHaveText('Checking availability…');
        await expect(usersPage.saveUserButton).toBeDisabled();

        await availability.release({ status: 200, json: { available: true } });
        await expect(usersPage.usernameStatus).toHaveText(`${freeUser.username} is available`);
        await expect(usersPage.saveUserButton).toBeEnabled();

        await usersApiMock.fulfill('usernameAvailable', 'GET', {
          status: 200,
          json: { available: false },
        });
        await usersPage.usernameInput.fill(takenUser.username);
        await expect(
          usersPage.getFieldError(`${takenUser.username} is already taken.`),
        ).toBeVisible();
        await expect(usersPage.usernameInput).toHaveAttribute('aria-invalid', 'true');
        await expect(usersPage.saveUserButton).toBeDisabled();
      },
    );

    test(
      'updates profile fields from the edit form',
      { tag: '@test-data' },
      async ({ page, baseURL, authenticatedUsersPage: usersPage, userDetailPage, apiTestUser }) => {
        assertTestDataTargetIsSafe(baseURL);
        // apiTestUser has no profile yet, so the form asks for role, country, birth date and a skill.
        await usersPage.refreshUsersButton.click();
        await usersPage.searchFor(apiTestUser.email);
        const row = usersPage.getUserRowById(apiTestUser.id);
        await usersPage.openEditUserDialog(row);
        await expect(usersPage.nameInput).toHaveValue(apiTestUser.name);
        await expect(usersPage.emailInput).toHaveValue(apiTestUser.email);
        await expect(usersPage.usernameInput).toHaveValue(apiTestUser.username);

        await usersPage.roleSelect.selectOption({ label: 'Designer' });
        await usersPage.chooseCountry('India');
        await usersPage.dateOfBirthInput.fill('1985-03-20');
        await usersPage.getStatusRadio('Suspended').check();
        await usersPage.getSkillCheckbox('Python').check();
        await usersPage.experienceSlider.fill('5');
        await usersPage.bioInput.fill('Edited bio.');
        await usersPage.saveUserButton.click();

        await expect(usersPage.editUserDialog).toBeHidden();
        await expect(usersPage.getToast(`Saved changes to ${apiTestUser.name}`)).toBeVisible();
        await expect(usersPage.getRowCell(row, 'role')).toHaveText('Designer');
        await expect(usersPage.getRowCell(row, 'status')).toHaveText('Suspended');
        await expect(usersPage.getRowCell(row, 'experience')).toHaveText('5 years');

        await row.getByRole('link', { name: apiTestUser.name }).click();
        await expect(page).toHaveURL(new RegExp(`/users/${apiTestUser.id}$`));
        await expect(userDetailPage.getField('country')).toHaveText('India');
        await expect(userDetailPage.getField('dob')).toHaveText(
          /^20 March 1985 \(\d+ years old\)$/,
        );
        await expect(userDetailPage.skillChips).toHaveText(['Python']);
        await expect(userDetailPage.getField('bio')).toHaveText('Edited bio.');
      },
    );

    test(
      'counts bio characters and enforces the limit',
      { tag: '@validation' },
      async ({ authenticatedUsersPage: usersPage }) => {
        const limitError = 'Bio must be 500 characters or fewer.';
        await usersPage.openAddUserDialog();
        await expect(usersPage.getBioCounter(0)).toBeVisible();

        await usersPage.bioInput.fill('a'.repeat(12));
        await expect(usersPage.getBioCounter(12)).toBeVisible();
        await usersPage.bioInput.fill('a'.repeat(500));
        await expect(usersPage.getBioCounter(500)).toBeVisible();
        // The textarea has no maxlength, so a 501st character goes in and the counter overflows.
        await usersPage.bioInput.fill('a'.repeat(501));
        await expect(usersPage.getBioCounter(501)).toBeVisible();

        await usersPage.saveUserButton.click();
        await expect(usersPage.addUserDialog).toBeVisible();
        await expect(usersPage.getFieldError(limitError)).toBeVisible();
        await expect(usersPage.bioInput).toHaveAttribute('aria-invalid', 'true');

        await usersPage.bioInput.fill('a'.repeat(500));
        await expect(usersPage.getFieldError(limitError)).toBeHidden();
        await expect(usersPage.getBioCounter(500)).toBeVisible();
      },
    );

    test('filters the country combobox and picks with the keyboard', async ({
      page,
      authenticatedUsersPage: usersPage,
    }) => {
      await usersPage.openAddUserDialog();
      await usersPage.countryInput.focus();
      await page.keyboard.type('ind');

      await expect(usersPage.countryInput).toHaveAttribute('aria-expanded', 'true');
      await expect(usersPage.countryOptions.getByRole('option')).toHaveText([
        /^India/,
        /^Indonesia/,
      ]);

      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(usersPage.countryInput).toHaveValue('Indonesia');
      await expect(usersPage.countryInput).toHaveAttribute('aria-expanded', 'false');
      await expect(usersPage.userDialog).toBeVisible();

      await usersPage.countryInput.fill('zzz');
      await expect(
        usersPage.countryOptions.getByText('No countries match', { exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(usersPage.countryInput).toHaveAttribute('aria-expanded', 'false');
      await expect(usersPage.addUserDialog).toBeVisible();
    });

    test('lists dropdown options matching /api/options and /api/countries', async ({
      request,
      authenticatedUsersPage: usersPage,
    }) => {
      // Both endpoints are public: they list what the form should offer.
      const options = (await (await request.get('/api/options')).json()) as Record<
        'roles' | 'statuses' | 'skills',
        { value: string; label: string }[]
      >;
      const countries = (await (await request.get('/api/countries')).json()) as {
        code: string;
        name: string;
      }[];

      await usersPage.openAddUserDialog();

      await expect(usersPage.roleSelect.getByRole('option')).toHaveText([
        'Choose a role',
        ...options.roles.map((role) => role.label),
      ]);
      await expect(usersPage.userDialog.getByRole('radio')).toHaveCount(options.statuses.length);
      for (const status of options.statuses) {
        await expect(usersPage.getStatusRadio(status.label)).toBeVisible();
      }
      // The dialog's only other checkbox is the two-step verification switch.
      await expect(usersPage.userDialog.getByRole('checkbox')).toHaveCount(
        options.skills.length + 1,
      );
      for (const skill of options.skills) {
        await expect(usersPage.getSkillCheckbox(skill.label)).toBeVisible();
      }

      // With nothing typed, the list shows every country in the endpoint's order.
      await usersPage.countryInput.click();
      await expect(usersPage.countryOptions.getByRole('option')).toHaveText(
        countries.map((country) => `${country.name}${country.code}`),
      );
    });

    test(
      'previews, removes and validates the avatar upload',
      { tag: '@validation' },
      async ({ authenticatedUsersPage: usersPage }) => {
        await usersPage.openAddUserDialog();
        await expect(usersPage.avatarPreview).toBeHidden();
        await expect(usersPage.removeAvatarButton).toBeHidden();
        await expect(usersPage.avatarHint).toBeVisible();

        const invalidFiles = [
          {
            file: { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') },
            error: 'Choose a PNG, JPEG, GIF or WebP image.',
          },
          {
            file: {
              name: 'big.png',
              mimeType: 'image/png',
              buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
            },
            error: 'Choose an image of 2 MB or less.',
          },
          {
            file: { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a png') },
            error: "That file couldn't be read as an image.",
          },
        ];
        for (const { file, error } of invalidFiles) {
          await test.step(`refuses ${file.name}`, async () => {
            await usersPage.avatarInput.setInputFiles(file);
            await expect(usersPage.getFieldError(error)).toBeVisible();
            await expect(usersPage.avatarPreview).toBeHidden();
          });
        }

        await usersPage.avatarInput.setInputFiles(pngAvatarFile);
        await expect(usersPage.avatarPreview).toBeVisible();
        await expect(
          usersPage.getFieldError("That file couldn't be read as an image."),
        ).toBeHidden();
        await expect(usersPage.userDialog.getByText('avatar.png', { exact: true })).toBeVisible();

        await usersPage.removeAvatarButton.click();
        await expect(usersPage.avatarPreview).toBeHidden();
        await expect(usersPage.removeAvatarButton).toBeHidden();
        await expect(usersPage.avatarHint).toBeVisible();
      },
    );

    test(
      'flags the server-named field on a message and field rejection',
      { tag: '@mocked' },
      async ({ authenticatedUsersPage: usersPage, usersApiMock, testData }) => {
        const newUser = createUniqueUserData(testData.newUser);
        const emailMessage = `Email ${newUser.email} already exists`;
        const usernameMessage = `Username ${newUser.username} already exists`;
        await usersApiMock.fulfill('list', 'POST', {
          status: 400,
          json: { message: emailMessage, field: 'email' },
        });

        await usersPage.openAddUserDialog();
        await usersPage.fillAddUserForm(newUser, testData.newUserProfile);
        await usersPage.saveUserButton.click();

        await expect(usersPage.userFormError).toHaveText(emailMessage);
        await expect(usersPage.emailInput).toHaveAttribute('aria-invalid', 'true');
        await expect(usersPage.emailInput).toBeFocused();
        await expect(usersPage.addUserDialog).toBeVisible();
        await expect(usersPage.getToast(`Added ${newUser.name}`)).toHaveCount(0);

        // A rejection naming another field moves the mark and the focus there.
        await usersApiMock.fulfill('list', 'POST', {
          status: 400,
          json: { message: usernameMessage, field: 'username' },
        });
        await usersPage.saveUserButton.click();
        await expect(usersPage.userFormError).toHaveText(usernameMessage);
        await expect(usersPage.usernameInput).toHaveAttribute('aria-invalid', 'true');
        await expect(usersPage.usernameInput).toBeFocused();
        await expect(usersPage.emailInput).not.toHaveAttribute('aria-invalid', 'true');
      },
    );

    test('hides edit and delete on protected users', async ({
      page,
      authenticatedUsersPage: usersPage,
      testData,
    }) => {
      const { deleteProtectedUserId, protectedUserName } = testData;
      // Searching first keeps paging in the shared workspace from hiding the row.
      await usersPage.searchFor('srinivasaimandi');
      const row = usersPage.getUserRowById(deleteProtectedUserId);
      await expect(row).toBeVisible();

      await expect(row.getByLabel('Protected', { exact: true })).toBeVisible();
      await expect(usersPage.getRowButton(row, 'Edit')).toHaveCount(0);
      await expect(usersPage.getRowButton(row, 'Delete')).toHaveCount(0);
      await expect(usersPage.getProtectedCheckbox(protectedUserName)).toBeDisabled();

      // Opening the edit dialog from the URL is refused too.
      await page.goto(`/usersPage.html?edit=${deleteProtectedUserId}`);
      await expect(usersPage.heading).toBeVisible();
      await expect(usersPage.getToast(`${protectedUserName} can't be edited`)).toBeVisible();
      await expect(usersPage.userDialog).toBeHidden();
      await expect(page).toHaveURL(/\/usersPage\.html$/);
    });

    test('updates the slider, skill and status controls', async ({
      page,
      authenticatedUsersPage: usersPage,
    }) => {
      const { experienceSlider, experienceValue } = usersPage;
      const [active, invited, suspended] = ['Active', 'Invited', 'Suspended'].map((status) =>
        usersPage.getStatusRadio(status),
      );
      const typescript = usersPage.getSkillCheckbox('TypeScript');
      const python = usersPage.getSkillCheckbox('Python');

      await usersPage.openAddUserDialog();
      await expect(experienceSlider).toHaveValue('0');
      await expect(experienceValue).toHaveText('0 years');
      await expect(active).toBeChecked();
      await expect(typescript).not.toBeChecked();
      await expect(python).not.toBeChecked();

      await experienceSlider.focus();
      await page.keyboard.press('ArrowRight');
      await expect(experienceValue).toHaveText('1 year');
      await page.keyboard.press('End');
      await expect(experienceSlider).toHaveValue('40');
      await expect(experienceValue).toHaveText('40 years');
      await experienceSlider.fill('12');
      await expect(experienceValue).toHaveText('12 years');

      await suspended.check();
      await expect(active).not.toBeChecked();
      await invited.check();
      await expect(invited).toBeChecked();
      await expect(suspended).not.toBeChecked();

      await typescript.check();
      await python.check();
      await expect(typescript).toBeChecked();
      await expect(python).toBeChecked();
      await typescript.uncheck();
      await expect(typescript).not.toBeChecked();
      await expect(python).toBeChecked();
    });
  });
});
