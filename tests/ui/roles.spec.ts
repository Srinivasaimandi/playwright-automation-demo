import { readDownload } from '../utils/download.ts';
import { getLoginCredentials } from '../utils/environment.ts';
import { expect, signedOutState, test } from './fixtures.ts';
import type { UsersPage } from './pages/users.page.ts';

/** Banner a viewer sees in place of the management controls. */
const viewerNotice = 'You have view-only access. Ask an admin to add, change or delete users.';

/** Toast a viewer gets for a link that would open the add or edit dialog. */
const viewersCantEditToast = "Viewers can't add or edit users";

/** Column of the experience value in a viewer's rows, which have no selection checkbox cell. */
const experienceColumn = 3;

/** Reads the experience of each listed user, in table order, as whole years. */
async function readExperienceYears(usersPage: UsersPage) {
  const years: number[] = [];
  for (const row of await usersPage.userRows.all()) {
    const cells = await row.getByRole('cell').allTextContents();
    years.push(Number.parseInt(cells[experienceColumn] ?? '', 10));
  }
  return years;
}

/** What admins and self-registered viewers can see and do. */
test.describe('Roles', { tag: ['@roles', '@test-data'] }, () => {
  // Each test registers its viewer in a workspace of its own, then signs in from scratch.
  test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) });

  test('a viewer sees the notice and no add, import, reset, select, edit or delete controls', async ({
    viewerUsersPage: usersPage,
  }) => {
    await expect(usersPage.viewerNotice).toHaveText(viewerNotice);

    await expect(usersPage.addUserButton).toBeHidden();
    await expect(usersPage.importButton).toBeHidden();
    await expect(usersPage.resetDataButton).toBeHidden();
    await expect(usersPage.selectAllCheckbox).toHaveCount(0);
    await expect(usersPage.rowCheckboxes).toHaveCount(0);
    await expect(usersPage.bulkBar).toBeHidden();
    await expect(usersPage.rowActionButtons).toHaveCount(0);
    // The rows are listed; only the controls that change users are missing.
    await expect(usersPage.userRows.first()).toBeVisible();
    await expect(usersPage.exportButton).toBeVisible();
  });

  test('a viewer opening ?new=1 or ?edit=<id> gets the toast "Viewers can\'t add or edit users"', async ({
    page,
    viewerUsersPage: usersPage,
    testData,
  }) => {
    const janeRow = usersPage.getUserRow(testData.existingUsers.jane.email);
    const janeId = await usersPage.getRowUserId(janeRow);

    for (const query of ['?new=1', `?edit=${janeId}`]) {
      await page.goto(`/usersPage.html${query}`);

      await expect(usersPage.errorToasts).toHaveText(viewersCantEditToast);
      await expect(usersPage.userDialog).toBeHidden();
      // The app drops the parameter, so a reload does not repeat the refusal.
      await expect(page).toHaveURL(/\/usersPage\.html$/);
    }
  });

  test("a viewer's detail page has no actions", async ({
    page,
    viewerUsersPage: usersPage,
    userDetailPage,
    testData,
  }) => {
    // Jane is not protected, so an admin would see Edit and Delete on her page.
    const { jane } = testData.existingUsers;
    await usersPage.getUserRow(jane.email).getByRole('link', { name: jane.name }).click();

    await expect(page).toHaveURL(/\/users\/\d+$/);
    await expect(userDetailPage.getHeading(jane.name)).toBeVisible();
    await expect(userDetailPage.getField('username')).toHaveText(jane.username);
    await expect(userDetailPage.editLink).toBeHidden();
    await expect(userDetailPage.deleteButton).toBeHidden();
    await expect(userDetailPage.protectedBadge).toBeHidden();
  });

  test('a viewer can search, sort, filter and export', async ({
    page,
    viewerUsersPage: usersPage,
    testData,
  }) => {
    const { jane } = testData.existingUsers;

    await test.step('search', async () => {
      await usersPage.searchFor(jane.username);
      await expect(usersPage.userRows).toHaveCount(1);
      await expect(usersPage.getUserRow(jane.email)).toBeVisible();
    });

    await test.step('export the search results', async () => {
      const downloadPromise = page.waitForEvent('download');
      await usersPage.exportButton.click();
      const download = await downloadPromise;

      expect(download.suggestedFilename()).toBe('users.csv');
      const csv = await readDownload(download);
      const lines = csv.trim().split(/\r?\n/);
      expect(lines, 'a header and one user').toHaveLength(2);
      expect(lines[1]).toContain(jane.email);
      await expect(usersPage.getToast('Exported 1 user')).toBeVisible();
    });

    await test.step('filter by role', async () => {
      await usersPage.searchFor('');
      await usersPage.roleFilter.selectOption({ label: 'Designer' });
      await expect(usersPage.userRows.first()).toBeVisible();
      await expect(usersPage.userRows.filter({ hasNotText: 'Designer' })).toHaveCount(0);
      await usersPage.roleFilter.selectOption({ label: 'All roles' });
      await expect(usersPage.userRows.filter({ hasNotText: 'Designer' }).first()).toBeVisible();
    });

    await test.step('sort by experience', async () => {
      const experienceHeader = usersPage.getColumnHeader('Experience');

      await usersPage.sortBy('Experience');
      await expect(experienceHeader).toHaveAttribute('aria-sort', 'ascending');
      await expect(async () => {
        const years = await readExperienceYears(usersPage);
        expect(years.length).toBeGreaterThan(1);
        expect(years).toEqual([...years].sort((a, b) => a - b));
      }).toPass();

      await usersPage.sortBy('Experience');
      await expect(experienceHeader).toHaveAttribute('aria-sort', 'descending');
      await expect(async () => {
        const years = await readExperienceYears(usersPage);
        expect(years.length).toBeGreaterThan(1);
        expect(years).toEqual([...years].sort((a, b) => b - a));
      }).toPass();
    });
  });

  test('the header shows the right access level for admin and viewer', async ({
    page,
    loginPage,
    viewerUsersPage: usersPage,
    viewerUser,
  }) => {
    const credentials = getLoginCredentials();
    if (!credentials) {
      test.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to sign in as the admin');
      return;
    }

    await expect(usersPage.currentUserName).toHaveText(viewerUser.username);
    await expect(usersPage.currentUserAccess).toHaveText('Viewer');

    await usersPage.logout();
    await expect(loginPage.heading).toBeVisible();
    await loginPage.login(credentials.username, credentials.password);

    await expect(page).toHaveURL(/\/usersPage\.html$/);
    await expect(usersPage.currentUserName).toHaveText(credentials.username);
    await expect(usersPage.currentUserAccess).toHaveText('Admin');
    await expect(usersPage.viewerNotice).toBeHidden();
    await expect(usersPage.addUserButton).toBeVisible();
  });
});
