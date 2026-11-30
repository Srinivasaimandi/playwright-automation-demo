import { test as base } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { ApiTestUser, NewUserData } from '../data/users.ts';
import { createUniqueUserData } from '../data/factories.ts';
import { usersTestData } from '../data/users.ts';
import { assertTestDataTargetIsSafe, getLoginCredentials } from '../utils/environment.ts';
import { AccountApiClient } from './utils/account-api-client.ts';
import { GraphqlClient } from './utils/graphql-client.ts';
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

  testData: async ({}, use) => {
    await use(usersTestData);
  },
});

export { expect } from '@playwright/test';
