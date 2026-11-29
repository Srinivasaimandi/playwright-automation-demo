import { expect, signedOutState, test } from '../fixtures.ts';
import { createUniqueUserData } from '../../data/factories.ts';
import { assertTestDataTargetIsSafe, getLoginCredentials } from '../../utils/environment.ts';

/** End-to-end user journeys for authentication and user management. */
test.describe('Users end-to-end journey', { tag: '@e2e' }, () => {
  // These journeys log in through the form, so they start signed out, each in a new workspace the
  // API fixtures share. The first one logs out, which revokes its API key; that must not be the
  // key the shared signed-in state uses.
  test.use({ storageState: async ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test('logs in, searches for a user, and logs out', async ({
    page,
    loginPage,
    usersPage,
    testData,
  }) => {
    const credentials = getLoginCredentials();
    if (!credentials) {
      test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this end-to-end test');
      return;
    }

    await loginPage.goto();
    await loginPage.login(credentials.username, credentials.password);
    await expect(page).toHaveURL(/\/usersPage\.html$/);
    await expect(usersPage.heading).toBeVisible();

    const jane = testData.existingUsers.jane;
    await usersPage.searchFor(jane.email);
    await expect(usersPage.getUserRow(jane.name)).toBeVisible();

    await usersPage.logout();
    await expect(page).toHaveURL(/\/index\.html\?reason=signed-out$/);
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.notice).toHaveText("You've signed out.");
  });

  test(
    'logs in, adds a user, updates it, and deletes it',
    { tag: '@test-data' },
    async ({ baseURL, page, loginPage, usersPage, usersApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);

      const credentials = getLoginCredentials();
      if (!credentials) {
        test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run this end-to-end test');
        return;
      }

      const newUser = createUniqueUserData(testData.newUser);
      const updatedName = `${newUser.name} Updated`;

      try {
        await loginPage.goto();
        await loginPage.login(credentials.username, credentials.password);
        await expect(page).toHaveURL(/\/usersPage\.html$/);
        await expect(usersPage.heading).toBeVisible();

        await usersPage.openAddUserDialog();
        await usersPage.fillAddUserForm(newUser, testData.newUserProfile);
        await usersPage.saveUserButton.click();

        await expect(usersPage.addUserDialog).toBeHidden();
        await expect(usersPage.getToast(`Added ${newUser.name}`)).toBeVisible();
        await expect(usersPage.getUserRow(newUser.name)).toBeVisible();

        // The name changes, so keep hold of the row by its user ID.
        const newUserId = await usersPage.getRowUserId(usersPage.getUserRow(newUser.name));
        const newUserRow = usersPage.getUserRowById(newUserId);
        await usersPage.openEditUserDialog(newUserRow);
        await usersPage.nameInput.fill(updatedName);
        await usersPage.saveUserButton.click();

        await expect(usersPage.editUserDialog).toBeHidden();
        await expect(newUserRow.getByRole('link', { name: updatedName })).toBeVisible();
        await expect(newUserRow).toContainText(newUser.email);

        await usersPage.deleteRow(newUserRow);
        await expect(usersPage.getUserRowById(newUserId)).toHaveCount(0);
        await expect(usersPage.getUserRow(updatedName)).toHaveCount(0);
      } finally {
        // The API fixtures sign in to this browser's workspace, so they see the user it added.
        await usersApi.deleteUsersByEmail([newUser.email]);
      }
    },
  );
});
