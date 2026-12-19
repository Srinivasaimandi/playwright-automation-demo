import type { Page } from '@playwright/test';
import type { MockApiUser } from '../../data/users.ts';
import { ApiMock } from './api-mock.ts';

export type { HeldRequest, HttpMethod, MockResponse, NetworkErrorCode } from './api-mock.ts';

/** URL matchers for the users-API endpoints the users screen calls. */
const endpoints = {
  /** `GET` lists users; `POST` creates one. */
  list: (url: URL) => url.pathname === '/api/users',
  /** `PUT` updates and `DELETE` removes the user with the ID in the path. */
  user: (url: URL) => /^\/api\/users\/\d+$/.test(url.pathname),
  /** `PUT` restores the seeded data. */
  resetData: (url: URL) => url.pathname === '/api/users/reset-data',
  /** `GET` checks whether a username is free. */
  usernameAvailable: (url: URL) => url.pathname === '/api/users/username-available',
  /** `GET` downloads users as CSV. */
  export: (url: URL) => url.pathname === '/api/users/export',
  /** `POST` imports users from CSV. */
  import: (url: URL) => url.pathname === '/api/users/import',
  /** `POST` deletes the users whose IDs are sent. */
  bulkDelete: (url: URL) => url.pathname === '/api/users/bulk-delete',
  /** `GET` lists the role, status and skill options for the user form. */
  options: (url: URL) => url.pathname === '/api/options',
  /** `GET` lists or searches countries. */
  countries: (url: URL) => url.pathname === '/api/countries',
  /** `GET` describes the signed-in session. */
  me: (url: URL) => url.pathname === '/api/me',
} as const;

export type UsersApiEndpoint = keyof typeof endpoints;

/** Network mocks for the users API. */
export class UsersApiMock extends ApiMock<UsersApiEndpoint> {
  constructor(page: Page) {
    super(page, endpoints);
  }

  /** Answers user-list requests with these users. */
  async respondWithUsers(users: readonly MockApiUser[]) {
    await this.fulfill('list', 'GET', { status: 200, json: users });
  }
}
