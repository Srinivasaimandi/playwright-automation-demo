import { createUniqueUserData } from '../data/factories.ts';
import { assertTestDataTargetIsSafe } from '../utils/environment.ts';
import { expect, test } from './fixtures.ts';

/** A 1x1 PNG, as the data URL the API stores for an uploaded avatar. */
const pngAvatar =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** Whole years between a date of birth and today. */
function ageOn(dateOfBirth: string, today = new Date()) {
  const born = new Date(`${dateOfBirth}T00:00:00`);
  const hadBirthday =
    today.getMonth() > born.getMonth() ||
    (today.getMonth() === born.getMonth() && today.getDate() >= born.getDate());
  return today.getFullYear() - born.getFullYear() - (hadBirthday ? 0 : 1);
}

/** One user's detail page: their profile, and the actions an admin can take on it. */
test.describe('User detail', { tag: '@user-detail' }, () => {
  test('opens the detail page from a name link in the list', async ({
    page,
    authenticatedUsersPage: usersPage,
    userDetailPage,
    testData,
  }) => {
    const { jane } = testData.existingUsers;
    await usersPage.searchFor(jane.name);

    await usersPage.getUserRow(jane.name).getByRole('link', { name: jane.name }).click();

    await expect(page).toHaveURL(/\/users\/\d+$/);
    await expect(page).toHaveTitle(`${jane.name} · Users App`);
    await expect(userDetailPage.getHeading(jane.name)).toBeVisible();
    await expect(userDetailPage.getField('email')).toHaveText(jane.email);
    await expect(userDetailPage.accountSection).toBeVisible();
    await expect(userDetailPage.profileSection).toBeVisible();
  });

  test(
    'shows every profile field formatted: country name, date of birth with age, skill chips',
    { tag: '@test-data' },
    async ({ baseURL, authenticatedUsersPage: _, userDetailPage, usersApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const dateOfBirth = '1994-06-15';
      const data = {
        ...createUniqueUserData(testData.newUser),
        role: 'developer',
        country: 'IN',
        dateOfBirth,
        skills: ['playwright', 'java'],
        bio: 'Writes automated tests.',
      };
      const user = await usersApi.createUser(data);

      try {
        await userDetailPage.goto(user.id);

        await expect(userDetailPage.getHeading(data.name)).toBeVisible();
        await expect(userDetailPage.getField('email')).toHaveText(data.email);
        await expect(userDetailPage.getField('username')).toHaveText(data.username);
        await expect(userDetailPage.getField('role')).toHaveText('Developer');
        await expect(userDetailPage.getField('country')).toHaveText('India');
        await expect(userDetailPage.getField('dob')).toHaveText(
          `15 June 1994 (${ageOn(dateOfBirth)} years old)`,
        );
        // Skills are listed in the app's order, not the order they were sent in.
        await expect(userDetailPage.skillChips).toHaveText(['Java', 'Playwright']);
        await expect(userDetailPage.getField('bio')).toHaveText(data.bio);
      } finally {
        await usersApi.deleteUserIfPresent(user.id);
      }
    },
  );

  test(
    'offers edit and delete to admins, and edit opens the edit dialog',
    { tag: '@test-data' },
    async ({ page, baseURL, authenticatedUsersPage: usersPage, userDetailPage, apiTestUser }) => {
      assertTestDataTargetIsSafe(baseURL);
      await userDetailPage.goto(apiTestUser.id);
      await expect(userDetailPage.getHeading(apiTestUser.name)).toBeVisible();
      await expect(userDetailPage.editLink).toBeVisible();
      await expect(userDetailPage.deleteButton).toBeVisible();

      await userDetailPage.editLink.click();

      await expect(page).toHaveURL(new RegExp(`/usersPage\\.html\\?edit=${apiTestUser.id}$`));
      await expect(usersPage.editUserDialog).toBeVisible();
      await expect(usersPage.nameInput).toHaveValue(apiTestUser.name);
      await expect(usersPage.emailInput).toHaveValue(apiTestUser.email);
      await expect(usersPage.usernameInput).toHaveValue(apiTestUser.username);
    },
  );

  test(
    'asks for confirmation before deleting and returns to the list on confirm',
    { tag: '@test-data' },
    async ({
      page,
      baseURL,
      authenticatedUsersPage: usersPage,
      userDetailPage,
      apiTestUser,
      usersApi,
    }) => {
      assertTestDataTargetIsSafe(baseURL);
      await userDetailPage.goto(apiTestUser.id);

      await userDetailPage.deleteButton.click();
      await expect(usersPage.deleteUserDialog).toHaveAccessibleName(`Delete ${apiTestUser.name}?`);
      await expect(usersPage.deleteUserMessage).toHaveText(
        `${apiTestUser.name} (${apiTestUser.username}) will no longer be able to sign in. This can't be undone.`,
      );
      await usersPage.cancelDeleteButton.click();
      await expect(usersPage.deleteUserDialog).toBeHidden();
      await expect(page).toHaveURL(`/users/${apiTestUser.id}`);
      expect(await usersApi.getUserStatus(apiTestUser.id)).toBe(200);

      await userDetailPage.deleteButton.click();
      await usersPage.confirmDeleteButton.click();

      await expect(page).toHaveURL(/\/usersPage\.html$/);
      await expect(usersPage.getToast(`Deleted ${apiTestUser.name}`)).toBeVisible();
      await expect(usersPage.getUserRow(apiTestUser.name)).toHaveCount(0);
      expect(await usersApi.getUserStatus(apiTestUser.id)).toBe(404);
    },
  );

  test('shows "User not found" for unknown, non-numeric or hidden ids', async ({
    page,
    authenticatedUsersPage: usersPage,
    userDetailPage,
  }) => {
    const cases = [
      { id: '999999', message: 'There is no user with id 999999. They may have been deleted.' },
      { id: 'abc', message: 'There is no user with id “abc”.' },
      // ID 0 is the admin account, which the app never shows.
      { id: '0', message: 'There is no user with id “0”.' },
    ];

    for (const { id, message } of cases) {
      await test.step(`id ${id}`, async () => {
        await userDetailPage.goto(id);

        await expect(userDetailPage.notFoundTitle).toBeVisible();
        await expect(page.getByText(message, { exact: true })).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
        await expect(userDetailPage.deleteButton).toBeHidden();
      });
    }

    await userDetailPage.backToAllUsersLink.click();
    await expect(usersPage.heading).toBeVisible();
  });

  test('shows the protected badge and no actions for the protected user', async ({
    authenticatedUsersPage: _,
    userDetailPage,
    testData,
  }) => {
    await userDetailPage.goto(testData.deleteProtectedUserId);

    await expect(userDetailPage.getHeading(testData.protectedUserName)).toBeVisible();
    await expect(userDetailPage.protectedBadge).toBeVisible();
    await expect(userDetailPage.protectedHint).toBeVisible();
    await expect(userDetailPage.editLink).toBeHidden();
    await expect(userDetailPage.deleteButton).toBeHidden();
  });

  test(
    'shows dashes for empty optional fields',
    { tag: '@test-data' },
    async ({ baseURL, authenticatedUsersPage: _, userDetailPage, apiTestUser }) => {
      assertTestDataTargetIsSafe(baseURL);
      // apiTestUser is created with only the required account fields.
      await userDetailPage.goto(apiTestUser.id);

      await expect(userDetailPage.getHeading(apiTestUser.name)).toBeVisible();
      await expect(userDetailPage.getField('username')).toHaveText(apiTestUser.username);
      for (const field of ['role', 'country', 'dob', 'bio', 'skills'] as const) {
        await expect(userDetailPage.getField(field)).toHaveText('—');
      }
      // Experience is a number, so it shows 0 rather than a dash.
      await expect(userDetailPage.getField('experience')).toHaveText('0 years');
      await expect(userDetailPage.skillChips).toHaveCount(0);
    },
  );

  test(
    'shows the uploaded avatar, or initials when there is none',
    { tag: '@test-data' },
    async ({ baseURL, authenticatedUsersPage: _, userDetailPage, usersApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const withAvatar = {
        ...createUniqueUserData(testData.newUser),
        name: 'Grace Hopper',
        avatar: pngAvatar,
      };
      const withoutAvatar = { ...createUniqueUserData(testData.newUser), name: 'Ada Lovelace' };
      const created = [
        await usersApi.createUser(withAvatar),
        await usersApi.createUser(withoutAvatar),
      ];

      try {
        await userDetailPage.goto(created[0].id);
        await expect(userDetailPage.getHeading(withAvatar.name)).toBeVisible();
        await expect(userDetailPage.avatarImage).toBeVisible();
        await expect(userDetailPage.avatarImage).toHaveAttribute('src', pngAvatar);
        await expect(userDetailPage.avatar).not.toHaveText('GH');

        await userDetailPage.goto(created[1].id);
        await expect(userDetailPage.getHeading(withoutAvatar.name)).toBeVisible();
        await expect(userDetailPage.avatar).toHaveText('AL');
        await expect(userDetailPage.avatarImage).toHaveCount(0);
      } finally {
        for (const { id } of created) {
          await usersApi.deleteUserIfPresent(id);
        }
      }
    },
  );

  test('returns to the list with search, filter and page preserved', async ({
    page,
    authenticatedUsersPage: usersPage,
    userDetailPage,
  }) => {
    // The seeded users give more than 5 active matches for "e", so a second page exists.
    await usersPage.searchFor('e');
    await usersPage.statusFilter.selectOption('Active');
    await usersPage.rowsPerPageSelect.selectOption('5');
    await usersPage.getPageButton(2).click();
    await expect(page).toHaveURL(/page=2/);
    const listUrl = page.url();

    await usersPage.userNameLinks.first().click();
    await expect(page).toHaveURL(/\/users\/\d+$/);
    await userDetailPage.allUsersLink.click();

    await expect(page).toHaveURL(listUrl);
    await expect(usersPage.searchInput).toHaveValue('e');
    await expect(usersPage.statusFilter).toHaveValue('active');
    await expect(usersPage.rowsPerPageSelect).toHaveValue('5');
    await expect(usersPage.getPageButton(2)).toHaveAttribute('aria-current', 'page');
  });

  test.describe('with a mocked user', { tag: '@mocked' }, () => {
    test('shows a load error when the user request fails', async ({
      page,
      authenticatedUsersPage: usersPage,
      userDetailPage,
      usersApiMock,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      await usersApiMock.fulfill('user', 'GET', {
        status: 500,
        json: { message: 'The user service is unavailable.' },
      });

      await userDetailPage.goto(alice.id);

      await expect(userDetailPage.loadError).toBeVisible();
      await expect(
        page.getByText('The user service is unavailable.', { exact: true }),
      ).toBeVisible();
      await expect(userDetailPage.getHeading(alice.name)).toBeHidden();
      await expect(userDetailPage.deleteButton).toBeHidden();

      await userDetailPage.backToAllUsersLink.click();
      await expect(usersPage.heading).toBeVisible();
    });

    test('keeps the user and shows an error toast when delete is refused', async ({
      page,
      authenticatedUsersPage: usersPage,
      userDetailPage,
      usersApiMock,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      await usersApiMock.fulfill('user', 'GET', { status: 200, json: alice });
      await usersApiMock.fulfill('user', 'DELETE', {
        status: 403,
        json: { message: 'This user cannot be deleted.' },
      });
      await userDetailPage.goto(alice.id);
      await expect(userDetailPage.getHeading(alice.name)).toBeVisible();

      await userDetailPage.deleteButton.click();
      await usersPage.confirmDeleteButton.click();

      await expect(usersPage.errorToasts).toHaveText(/This user cannot be deleted\./);
      await expect(page).toHaveURL(`/users/${alice.id}`);
      await expect(userDetailPage.getHeading(alice.name)).toBeVisible();
      await expect(userDetailPage.deleteButton).toBeEnabled();
    });

    test('shows a loading state until a slow user response arrives', async ({
      authenticatedUsersPage: _,
      userDetailPage,
      usersApiMock,
      testData,
    }) => {
      const { alice } = testData.mockUsers;
      const userRequest = await usersApiMock.hold('user', 'GET');

      await userDetailPage.goto(alice.id);
      await userRequest.received;

      await expect(userDetailPage.loadingCard).toBeVisible();
      await expect(userDetailPage.loadingCard).toHaveAttribute('aria-busy', 'true');
      await expect(userDetailPage.getHeading(alice.name)).toBeHidden();

      await userRequest.release({ status: 200, json: alice });

      await expect(userDetailPage.getHeading(alice.name)).toBeVisible();
      await expect(userDetailPage.loadingCard).toBeHidden();
    });
  });
});
