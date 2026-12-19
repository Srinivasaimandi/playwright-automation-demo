import type { APIResponse } from '@playwright/test';
import { createUniqueUserData } from '../data/factories.ts';
import { readOnlyMessage, sampleUsers } from '../data/users.ts';
import { buildImportCsv, exportColumns, parseCsv } from '../utils/csv.ts';
import { assertTestDataTargetIsSafe } from '../utils/environment.ts';
import { expect, test } from './fixtures.ts';
import { parseApiResponse } from './utils/parse-response.ts';
import {
  ApiBulkDeleteResultSchema,
  ApiErrorSchema,
  ApiImportErrorSchema,
  ApiImportResultSchema,
  ApiUserSchema,
  ApiValidationErrorSchema,
} from './utils/schemas.ts';
import type { UsersApiClient } from './utils/users-api-client.ts';

/** Checks a CSV export response's headers and returns its records. */
async function readCsvExport(response: APIResponse) {
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^text\/csv/);
  expect(response.headers()['content-disposition']).toBe('attachment; filename="users.csv"');
  const text = await response.text();
  expect(text.split(/\r?\n/)[0]).toBe(exportColumns.join(','));
  const records = parseCsv(text);
  expect(Number(response.headers()['x-total-count'])).toBe(records.length);
  return records;
}

/** Contract and CRUD smoke coverage for the documented users API. */
test.describe('Users API', { tag: '@api' }, () => {
  test('GET /users rejects requests without an API key', async ({ request }) => {
    const response = await request.get('/api/users');
    const error = await parseApiResponse(response, ApiErrorSchema, 401);

    expect(error.message).toBe('Unauthorized: Invalid API Key');
  });

  test('GET /users returns the seeded users', async ({ usersApi, testData }) => {
    const users = await usersApi.listUsers();
    const jane = users.find((user) => user.username === testData.existingUsers.jane.username);

    expect(jane).toMatchObject(testData.existingUsers.jane);
  });

  test('GET /users/search filters by email', async ({ usersApi, testData }) => {
    const jane = testData.existingUsers.jane;
    const users = await usersApi.searchUsers({ email: jane.email });
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject(jane);
  });

  test('GET /users/count returns a positive count', async ({ usersApi }) => {
    await expect(usersApi.getUserCount()).resolves.toBeGreaterThan(0);
  });

  test('POST /users rejects incomplete payloads with a schema-valid error', async ({
    usersApi,
  }) => {
    const response = await usersApi.createUserResponse({});
    const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);

    expect(error.message).toBe('All fields are required for each user');
  });

  test('GET, PUT, and DELETE /users/{id} return schema-valid errors for missing users', async ({
    usersApi,
  }) => {
    const missingUserId = 999_999_999;
    const responses = [
      await usersApi.getUserResponse(missingUserId),
      await usersApi.updateUserResponse(missingUserId, { name: 'Missing User' }),
      await usersApi.deleteUserResponse(missingUserId),
    ];

    for (const response of responses) {
      await expect(parseApiResponse(response, ApiErrorSchema, 404)).resolves.toMatchObject({
        message: 'User not found',
      });
    }
  });

  test(
    'GET /users/{id} returns a created user',
    { tag: '@test-data' },
    async ({ usersApi, apiTestUser }) => {
      const user = await usersApi.getUser(apiTestUser.id);
      expect(user).toMatchObject({
        id: apiTestUser.id,
        name: apiTestUser.name,
        email: apiTestUser.email,
        username: apiTestUser.username,
      });
    },
  );

  test(
    'PUT /users/{id} updates only the supplied fields of a created user',
    { tag: '@test-data' },
    async ({ usersApi, apiTestUser }) => {
      const updatedName = `${apiTestUser.name} Updated`;
      await usersApi.updateUser(apiTestUser.id, { name: updatedName });

      await expect(usersApi.getUser(apiTestUser.id)).resolves.toMatchObject({
        name: updatedName,
        email: apiTestUser.email,
        username: apiTestUser.username,
      });
    },
  );

  test(
    'DELETE /users/{id} removes a created user',
    { tag: '@test-data' },
    async ({ usersApi, apiTestUser }) => {
      await usersApi.deleteUser(apiTestUser.id);

      // The app assigns ids as max(id) + 1, so a user created by a parallel test can reuse
      // this id right after the delete. Assert on the deleted user's unique email instead.
      await expectNoUserWithEmail(usersApi, apiTestUser.email);
    },
  );

  test('POST /login rejects invalid credentials', async ({ request }) => {
    const response = await request.post('/api/login', {
      data: { username: 'no-such-user', password: 'wrong-password' },
    });
    const error = await parseApiResponse(response, ApiErrorSchema, 401);

    expect(error.message).toBe('Invalid credentials');
  });

  test('GET /users rejects an unknown API key', async ({ request }) => {
    const response = await request.get('/api/users', {
      headers: { 'x-api-key': 'not-a-real-api-key' },
    });
    const error = await parseApiResponse(response, ApiErrorSchema, 401);

    expect(error.message).toBe('Unauthorized: Invalid API Key');
  });

  test('POST /logout revokes the API key it is sent with', async ({ usersApi }) => {
    // The fixture logs in for this test alone, so revoking its key affects no other test.
    await usersApi.logout();

    const response = await usersApi.searchUsersResponse({});
    const error = await parseApiResponse(response, ApiErrorSchema, 401);
    expect(error.message).toBe('Unauthorized: Invalid API Key');
  });

  test('GET /users/search returns 204 No Content when nothing matches', async ({
    usersApi,
    testData,
  }) => {
    const response = await usersApi.searchUsersResponse({ name: testData.searches.noResults });

    expect(response.status()).toBe(204);
  });

  test(
    'POST /users rejects a duplicate email',
    { tag: '@test-data' },
    async ({ usersApi, apiTestUser, testData }) => {
      const duplicate = { ...createUniqueUserData(testData.newUser), email: apiTestUser.email };
      const response = await usersApi.createUserResponse(duplicate);
      await deleteIfCreated(usersApi, response);

      const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);
      expect(error.message).toBe(`Email ${apiTestUser.email} already exists`);
    },
  );

  test(
    'POST /users rejects a duplicate username',
    { tag: '@test-data' },
    async ({ usersApi, apiTestUser, testData }) => {
      const duplicate = {
        ...createUniqueUserData(testData.newUser),
        username: apiTestUser.username,
      };
      const response = await usersApi.createUserResponse(duplicate);
      await deleteIfCreated(usersApi, response);

      const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);
      expect(error.message).toBe(`Username ${apiTestUser.username} already exists`);
    },
  );

  test(
    'DELETE /users/{id} refuses to delete the protected seeded user',
    // Tagged @test-data because a regression here would delete a real record.
    { tag: '@test-data' },
    async ({ baseURL, usersApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const protectedId = testData.deleteProtectedUserId;

      const response = await usersApi.deleteUserResponse(protectedId);
      const error = await parseApiResponse(response, ApiErrorSchema, 403);

      expect(error.message).toBe(`User with id ${protectedId} is restricted from deleting`);
      await expect(usersApi.getUserStatus(protectedId)).resolves.toBe(200);
    },
  );

  /** Bulk creation; the API validates the whole batch and saves nothing if any user is rejected. */
  test.describe('POST /users/bulk', { tag: '@test-data' }, () => {
    test('creates every user in the batch', async ({ baseURL, usersApi, testData }) => {
      assertTestDataTargetIsSafe(baseURL);
      const users = [
        createUniqueUserData(testData.newUser),
        createUniqueUserData(testData.newUser),
      ];

      try {
        const created = await usersApi.bulkAddUsers(users);

        expect(created).toHaveLength(users.length);
        for (const [index, user] of users.entries()) {
          const expected = { name: user.name, email: user.email, username: user.username };
          expect(created[index]).toMatchObject(expected);
          await expect(usersApi.getUser(created[index].id)).resolves.toMatchObject(expected);
        }
      } finally {
        await usersApi.deleteUsersByEmail(users.map((user) => user.email));
      }
    });

    test('rejects the batch and saves no one when a user is missing a field', async ({
      baseURL,
      usersApi,
      testData,
    }) => {
      assertTestDataTargetIsSafe(baseURL);
      const valid = createUniqueUserData(testData.newUser);
      const incomplete = { ...createUniqueUserData(testData.newUser), password: '' };

      try {
        const response = await usersApi.bulkAddUsersResponse([valid, incomplete]);

        const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);
        expect(error.message).toBe('All fields are required for each user');
        await expectNoUserWithEmail(usersApi, valid.email);
      } finally {
        await usersApi.deleteUsersByEmail([valid.email, incomplete.email]);
      }
    });

    test('rejects the batch when a user duplicates an existing email', async ({
      usersApi,
      apiTestUser,
      testData,
    }) => {
      const valid = createUniqueUserData(testData.newUser);
      const duplicate = { ...createUniqueUserData(testData.newUser), email: apiTestUser.email };

      try {
        const response = await usersApi.bulkAddUsersResponse([valid, duplicate]);

        const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);
        expect(error.message).toBe(`Email ${apiTestUser.email} already exists`);
        await expectNoUserWithEmail(usersApi, valid.email);
      } finally {
        await usersApi.deleteUsersByEmail([valid.email]);
      }
    });

    test('rejects a batch that repeats the same username', async ({
      baseURL,
      usersApi,
      testData,
    }) => {
      assertTestDataTargetIsSafe(baseURL);
      const first = createUniqueUserData(testData.newUser);
      const second = { ...createUniqueUserData(testData.newUser), username: first.username };

      try {
        const response = await usersApi.bulkAddUsersResponse([first, second]);

        const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);
        expect(error.message).toBe(`Username ${first.username} already exists`);
        await expectNoUserWithEmail(usersApi, first.email);
      } finally {
        await usersApi.deleteUsersByEmail([first.email, second.email]);
      }
    });
  });

  /** Export, import and bulk delete. */
  test.describe('export, import and bulk delete', () => {
    test('GET /api/users/export returns CSV honouring filters and ids', async ({ usersApi }) => {
      const { john, jane, vladimir } = sampleUsers;

      const all = await readCsvExport(await usersApi.exportUsersResponse());
      expect(all).toHaveLength(sampleUsers.apiUserCount);
      expect(Object.keys(all[0])).not.toContain('password');

      const developers = await readCsvExport(
        await usersApi.exportUsersResponse({ role: 'developer' }),
      );
      expect(developers.map((record) => record.name)).toEqual([...sampleUsers.developerNames]);

      const chosenAndActive = await readCsvExport(
        await usersApi.exportUsersResponse({
          ids: `${john.id},${jane.id},${vladimir.id}`,
          status: 'active',
        }),
      );
      expect(chosenAndActive.map((record) => record.name)).toEqual([john.name, jane.name]);

      const chosenSorted = await readCsvExport(
        await usersApi.exportUsersResponse({ ids: `${jane.id},${john.id}`, sort: '-name' }),
      );
      expect(chosenSorted.map((record) => record.id)).toEqual([String(john.id), String(jane.id)]);

      const badIds = await usersApi.exportUsersResponse({ ids: 'one,two' });
      await expect(parseApiResponse(badIds, ApiValidationErrorSchema, 400)).resolves.toEqual({
        field: 'ids',
        message: 'ids must be a comma-separated list of user ids, e.g. ids=1,2,3',
      });

      const badRole = await usersApi.exportUsersResponse({ role: 'bogus' });
      await expect(parseApiResponse(badRole, ApiValidationErrorSchema, 400)).resolves.toMatchObject(
        {
          field: 'role',
        },
      );
    });

    test(
      'POST /api/users/bulk-delete rejects bad input and spares protected users',
      { tag: '@test-data' },
      async ({ baseURL, usersApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const first = await usersApi.createUser(createUniqueUserData(testData.newUser));
        const second = await usersApi.createUser(createUniqueUserData(testData.newUser));
        const missingId = 999_999_999;
        try {
          for (const body of [{}, { ids: [] }, { ids: 'all' }]) {
            const response = await usersApi.bulkDeleteUsersResponse(body);
            await expect(
              parseApiResponse(response, ApiValidationErrorSchema, 400),
            ).resolves.toEqual({
              field: 'ids',
              message: 'ids must be a non-empty array of user ids',
            });
          }
          for (const ids of [[first.id, 'two'], [first.id, 1.5], [-1]]) {
            const response = await usersApi.bulkDeleteUsersResponse({ ids });
            await expect(
              parseApiResponse(response, ApiValidationErrorSchema, 400),
            ).resolves.toEqual({
              field: 'ids',
              message: 'Every id must be a whole number',
            });
          }

          // All or nothing: a protected or missing ID leaves every user in place.
          const withProtected = await usersApi.bulkDeleteUsersResponse({
            ids: [first.id, testData.deleteProtectedUserId],
          });
          await expect(
            parseApiResponse(withProtected, ApiValidationErrorSchema, 403),
          ).resolves.toEqual({
            field: 'ids',
            message: `User with id ${testData.deleteProtectedUserId} is restricted from deleting`,
          });
          const withMissing = await usersApi.bulkDeleteUsersResponse({
            ids: [first.id, missingId],
          });
          await expect(
            parseApiResponse(withMissing, ApiValidationErrorSchema, 404),
          ).resolves.toEqual({ field: 'ids', message: `User not found: ${missingId}` });
          expect(await usersApi.getUserStatus(first.id)).toBe(200);
          expect(await usersApi.getUserStatus(testData.deleteProtectedUserId)).toBe(200);

          // Repeated IDs count once.
          const deleted = await usersApi.bulkDeleteUsersResponse({
            ids: [first.id, second.id, first.id],
          });
          await expect(parseApiResponse(deleted, ApiBulkDeleteResultSchema)).resolves.toEqual({
            deleted: [first.id, second.id],
            count: 2,
          });
          expect(await usersApi.getUserStatus(first.id)).toBe(404);
          expect(await usersApi.getUserStatus(second.id)).toBe(404);
        } finally {
          await usersApi.deleteUserIfPresent(first.id);
          await usersApi.deleteUserIfPresent(second.id);
        }
      },
    );

    test(
      'POST /api/users/import validates rows',
      { tag: '@test-data' },
      async ({ baseURL, usersApi, testData }) => {
        assertTestDataTargetIsSafe(baseURL);
        const valid = [
          createUniqueUserData(testData.newUser),
          createUniqueUserData(testData.newUser),
        ];
        const rejected = createUniqueUserData(testData.newUser);
        const countBefore = await usersApi.getUserCount();
        try {
          const notCsv = await usersApi.importUsersResponse('{}', 'application/json');
          await expect(parseApiResponse(notCsv, ApiImportErrorSchema, 415)).resolves.toEqual({
            field: null,
            message: 'Send the CSV file as the request body with Content-Type: text/csv',
          });

          for (const [csv, message] of [
            ['', 'The file is empty'],
            ['name,email,username\nAnn Lee,ann@example.test,annlee\n', 'Missing column: password'],
            ['name,email,username,password\n', 'The file has a header row but no users'],
          ]) {
            const response = await usersApi.importUsersResponse(csv);
            await expect(parseApiResponse(response, ApiImportErrorSchema, 400)).resolves.toEqual({
              field: null,
              message,
            });
          }

          // Row 1 is the header. A failing row stops the whole file, valid rows included.
          const withErrors = await usersApi.importUsersResponse(
            buildImportCsv([
              rejected,
              { ...valid[0], email: 'not-an-email' },
              { ...valid[1], username: sampleUsers.john.username },
            ]),
          );
          await expect(parseApiResponse(withErrors, ApiImportErrorSchema, 400)).resolves.toEqual({
            field: null,
            message: '2 rows have errors; no users were imported',
            errors: [
              {
                row: 3,
                field: 'email',
                message: 'Email not-an-email is not a valid email address',
              },
              {
                row: 4,
                field: 'username',
                message: `Username ${sampleUsers.john.username} already exists`,
              },
            ],
          });
          expect(await usersApi.getUserCount()).toBe(countBefore);

          const imported = await parseApiResponse(
            await usersApi.importUsersResponse(buildImportCsv(valid)),
            ApiImportResultSchema,
            201,
          );
          expect(imported.imported).toBe(2);
          expect(imported.users.map((user) => user.email)).toEqual(valid.map((user) => user.email));
          expect(await usersApi.getUserCount()).toBe(countBefore + 2);
          await expect(usersApi.searchUsers({ email: valid[0].email })).resolves.toHaveLength(1);
        } finally {
          await usersApi.deleteUsersByEmail([...valid, rejected].map((user) => user.email));
        }
      },
    );
  });

  test.describe('as a viewer', { tag: '@test-data' }, () => {
    test('a viewer key reads users through every GET endpoint', async ({
      viewerUsersApi,
      viewerUser,
      testData,
    }) => {
      const { jane } = testData.existingUsers;

      const users = await viewerUsersApi.listUsers();
      expect(users).toEqual(
        expect.arrayContaining([
          expect.objectContaining(jane),
          expect.objectContaining({ id: viewerUser.id, username: viewerUser.username }),
        ]),
      );
      await expect(viewerUsersApi.getUserCount()).resolves.toBe(users.length);

      const [found] = await viewerUsersApi.searchUsers({ email: jane.email });
      expect(found).toMatchObject(jane);
      await expect(viewerUsersApi.getUser(found!.id)).resolves.toMatchObject(jane);

      const exported = await viewerUsersApi.exportUsersResponse();
      expect(exported.status()).toBe(200);
      expect(exported.headers()['content-type']).toContain('text/csv');
      expect(await exported.text()).toContain(jane.email);
    });

    test('a viewer key gets 403 on every write and changes nothing', async ({
      viewerUsersApi,
      viewerUser,
      testData,
    }) => {
      const { jane } = testData.existingUsers;
      const [target] = await viewerUsersApi.searchUsers({ email: jane.email });
      expect(target).toBeDefined();
      const newUser = createUniqueUserData(testData.newUser);
      const bulkUser = createUniqueUserData(testData.newUser);
      const csvUser = createUniqueUserData(testData.newUser);

      const writes = {
        'POST /users': () => viewerUsersApi.createUserResponse(newUser),
        'POST /users/bulk': () => viewerUsersApi.bulkAddUsersResponse([bulkUser]),
        'PUT /users/{id}': () => viewerUsersApi.updateUserResponse(target!.id, { name: 'Changed' }),
        'DELETE /users/{id}': () => viewerUsersApi.deleteUserResponse(target!.id),
        'POST /users/bulk-delete': () => viewerUsersApi.bulkDeleteUsersResponse([target!.id]),
        'POST /users/import': () =>
          viewerUsersApi.importUsersResponse(
            `name,email,username,password\n${csvUser.name},${csvUser.email},${csvUser.username},${csvUser.password}\n`,
          ),
        'PUT /users/reset-data': () => viewerUsersApi.resetDataResponse(),
      };

      for (const [operation, send] of Object.entries(writes)) {
        await test.step(operation, async () => {
          const error = await parseApiResponse(await send(), ApiErrorSchema, 403);
          expect(error).toEqual({ code: 'READ_ONLY', message: readOnlyMessage });
        });
      }

      // Nothing was added, changed or deleted, and no reset removed the registered viewer.
      for (const { email } of [newUser, bulkUser, csvUser]) {
        const search = await viewerUsersApi.searchUsersResponse({ email });
        expect(search.status(), `user ${email} was created`).toBe(204);
      }
      await expect(viewerUsersApi.getUser(target!.id)).resolves.toMatchObject(jane);
      await expect(viewerUsersApi.getUserStatus(viewerUser.id)).resolves.toBe(200);
    });
  });
});

/** Asserts that no user with this email was saved. */
async function expectNoUserWithEmail(usersApi: UsersApiClient, email: string) {
  const response = await usersApi.searchUsersResponse({ email });
  expect(response.status(), `a user with email ${email} was saved`).toBe(204);
}

/** Removes a user that a rejection test created by mistake, so a regression does not leak data. */
async function deleteIfCreated(usersApi: UsersApiClient, response: APIResponse) {
  if (response.status() === 201) {
    const { id } = ApiUserSchema.parse(await response.json());
    await usersApi.deleteUserIfPresent(id);
  }
}
