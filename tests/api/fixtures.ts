import { test as base } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { ApiTestUser, NewUserData } from '../data/users.ts';
import { createUniqueUserData } from '../data/factories.ts';
import { usersTestData } from '../data/users.ts';
import { assertTestDataTargetIsSafe, getLoginCredentials } from '../utils/environment.ts';
import { AccountApiClient } from './utils/account-api-client.ts';
import { GraphqlClient } from './utils/graphql-client.ts';
import { TimingApiClient } from './utils/timing-api-client.ts';
import { requestApiKey, UsersApiClient } from './utils/users-api-client.ts';

/** API resources provided to each API test. */
type ApiFixtures = {
  /**
   * The workspace (private copy of the users) the API clients sign in to. Undefined gives each
   * test a new workspace; UI fixtures set it to the browser's workspace.
   */
  apiWorkspace: string | undefined;
  /** One login per test, shared by the REST and GraphQL clients so both see the same data. */
  apiKey: string;
  usersApi: UsersApiClient;
  graphqlApi: GraphqlClient;
  apiTestUser: ApiTestUser;
  /** Registration and the test inbox, in `apiWorkspace` (or a new workspace when that is unset). */
  accountApi: AccountApiClient;
  /** A unique self-registered user with two-step verification on, in `accountApi`'s workspace. */
  twoFactorUser: NewUserData;
  /** Saved delay and chaos settings for `apiWorkspace`, turned off again after the test. */
  timingApi: TimingApiClient;
  /** A self-registered viewer in `accountApi`'s workspace. */
  viewerUser: ApiTestUser;
  /** A login key for `viewerUser`, on the same workspace. */
  viewerApiKey: string;
  viewerUsersApi: UsersApiClient;
  viewerGraphqlApi: GraphqlClient;
  /**
   * Replaces the workspace's users with the sample users plus `generate` made-up ones through
   * `POST /api/test/seed`; the workspace is reset to the sample users afterwards.
   */
  seedWorkspace: (generate: number) => Promise<void>;
  testData: typeof usersTestData;
};

/** API tests with authenticated requests and disposable user data. */
export const test = base.extend<ApiFixtures>({
  apiWorkspace: async ({}, use) => {
    await use(undefined);
  },

  apiKey: async ({ request, apiWorkspace }, use) => {
    const credentials = getLoginCredentials();
    if (!credentials) {
      base.skip(true, 'Set LOGIN_USERNAME and LOGIN_PASSWORD to run API tests');
      return;
    }

    await use(await requestApiKey(request, credentials, apiWorkspace));
  },

  usersApi: async ({ request, apiKey }, use) => {
    await use(UsersApiClient.withApiKey(request, apiKey));
  },

  graphqlApi: async ({ request, apiKey }, use) => {
    await use(GraphqlClient.withApiKey(request, apiKey));
  },

  apiTestUser: async ({ baseURL, usersApi, testData }, use) => {
    assertTestDataTargetIsSafe(baseURL);

    const userData = createUniqueUserData(testData.newUser);
    const createdUser = await usersApi.createUser(userData);

    try {
      await use({ ...userData, id: createdUser.id });
    } finally {
      // Clean up by the unique email, which tolerates the test having already deleted the user.
      await usersApi.deleteUsersByEmail([userData.email]);
    }
  },

  accountApi: async ({ request, apiWorkspace }, use) => {
    await use(new AccountApiClient(request, apiWorkspace ?? `pw-${randomUUID()}`));
  },

  twoFactorUser: async ({ baseURL, accountApi, testData }, use) => {
    assertTestDataTargetIsSafe(baseURL);

    const userData = createUniqueUserData(testData.newUser);
    await accountApi.register({ ...userData, twoFactor: true });
    // No clean-up: the user exists only in this test's own workspace, which no other test uses.
    await use(userData);
  },

  timingApi: async ({ request, apiKey }, use) => {
    const timingApi = new TimingApiClient(request, apiKey);
    try {
      await use(timingApi);
    } finally {
      await timingApi.turnOff();
    }
  },

  viewerUser: async ({ baseURL, accountApi, testData }, use) => {
    assertTestDataTargetIsSafe(baseURL);
    const userData = createUniqueUserData(testData.newUser);
    const { id } = await accountApi.register(userData);
    // No clean-up: the user exists only in this test's own workspace, which no other test uses.
    await use({ ...userData, id });
  },

  viewerApiKey: async ({ request, accountApi, viewerUser }, use) => {
    const { username, password } = viewerUser;
    await use(await requestApiKey(request, { username, password }, accountApi.workspace));
  },

  viewerUsersApi: async ({ request, viewerApiKey }, use) => {
    await use(UsersApiClient.withApiKey(request, viewerApiKey));
  },

  viewerGraphqlApi: async ({ request, viewerApiKey }, use) => {
    await use(GraphqlClient.withApiKey(request, viewerApiKey));
  },

  seedWorkspace: async ({ request, apiKey, baseURL }, use) => {
    assertTestDataTargetIsSafe(baseURL);
    const headers = { 'x-api-key': apiKey };
    let seeded = false;
    try {
      await use(async (generate) => {
        const response = await request.post('/api/test/seed', {
          headers,
          data: { keepSampleUsers: true, generate },
        });
        if (response.status() !== 201) {
          throw new Error(`POST /api/test/seed returned ${response.status()}`);
        }
        seeded = true;
      });
    } finally {
      if (seeded) {
        const response = await request.post('/api/test/reset', { headers });
        if (response.status() !== 200) {
          throw new Error(`POST /api/test/reset returned ${response.status()}`);
        }
      }
    }
  },

  testData: async ({}, use) => {
    await use(usersTestData);
  },
});

export { expect } from '@playwright/test';
