import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { NewUserData, NewUserWithProfile } from '../../data/users.ts';
import { assertApiStatus, parseApiResponse } from './parse-response.ts';
import type { ApiUser } from './schemas.ts';
import {
  ApiMessageSchema,
  ApiSessionSchema,
  ApiUserCountSchema,
  ApiUserRecordSchema,
  ApiUserSchema,
  ApiUsersSchema,
} from './schemas.ts';
import type { LoginCredentials } from '../../utils/environment.ts';

/**
 * Every REST operation this client calls, as `METHOD /path` in the OpenAPI document's notation.
 * The OpenAPI contract test checks this list against the published document in both directions.
 */
export const usersApiOperations = [
  'POST /login',
  'POST /logout',
  'GET /users',
  'POST /users',
  'GET /users/search',
  'GET /users/count',
  'PUT /users/reset-data',
  'POST /users/bulk',
  'GET /users/{id}',
  'PUT /users/{id}',
  'DELETE /users/{id}',
  'GET /users/export',
  'POST /users/import',
  'POST /users/bulk-delete',
] as const;

/** Filters, sort and ID list accepted by `GET /users/export`. */
export type ExportParams = Partial<
  Record<'q' | 'role' | 'status' | 'country' | 'sort' | 'ids', string>
>;

/**
 * Logs in and returns the validated API key used by the REST and GraphQL clients.
 * Each login key works on one workspace (a private copy of the users). Without a workspace, the app
 * creates a new one; pass the browser's workspace to work on the data a UI test sees.
 * @param request Playwright's API request context.
 * @param credentials Account credentials from the selected environment.
 * @param workspace The workspace to sign in to, or undefined for a new one.
 */
export async function requestApiKey(
  request: APIRequestContext,
  credentials: LoginCredentials,
  workspace?: string,
): Promise<string> {
  const response = await request.post('/api/login', {
    data: credentials,
    headers: workspace ? { 'x-workspace': workspace } : {},
  });
  const { apiKey } = await parseApiResponse(response, ApiSessionSchema);
  return apiKey;
}

/** Authenticated client for the documented Users API endpoints. */
export class UsersApiClient {
  private readonly request: APIRequestContext;
  private readonly headers: Readonly<Record<string, string>>;

  private constructor(request: APIRequestContext, apiKey: string) {
    this.request = request;
    this.headers = { 'x-api-key': apiKey };
  }

  /**
   * Authenticates with the API and validates the returned API key.
   * @param request Playwright's API request context.
   * @param credentials Account credentials from the selected environment.
   * @param workspace The workspace to sign in to, or undefined for a new one.
   */
  static async login(
    request: APIRequestContext,
    credentials: LoginCredentials,
    workspace?: string,
  ) {
    return new UsersApiClient(request, await requestApiKey(request, credentials, workspace));
  }

  /**
   * Returns a client for an API key from an earlier login, so it shares that login's workspace.
   * @param request Playwright's API request context.
   * @param apiKey A key returned by `requestApiKey`.
   */
  static withApiKey(request: APIRequestContext, apiKey: string) {
    return new UsersApiClient(request, apiKey);
  }

  /** Revokes this client's API key; every later call with it is rejected with 401. */
  async logout() {
    const response = await this.request.post('/api/logout', { headers: this.headers });
    assertApiStatus(response, 204);
  }

  /** Returns users after validating each response record. */
  async listUsers(): Promise<ApiUser[]> {
    const response = await this.request.get('/api/users', { headers: this.headers });
    return parseApiResponse(response, ApiUsersSchema);
  }

  /** Searches users by optional name or email values. */
  async searchUsers(params: { name?: string; email?: string }): Promise<ApiUser[]> {
    const response = await this.searchUsersResponse(params);
    return parseApiResponse(response, ApiUsersSchema);
  }

  /** Sends an authenticated search request and returns its unparsed response. */
  async searchUsersResponse(params: { name?: string; email?: string }): Promise<APIResponse> {
    return this.request.get('/api/users/search', { headers: this.headers, params });
  }

  /** Returns the validated number of users stored by the API. */
  async getUserCount(): Promise<number> {
    const response = await this.request.get('/api/users/count', { headers: this.headers });
    const { count } = await parseApiResponse(response, ApiUserCountSchema);
    return count;
  }

  /** Returns a validated user record by ID. */
  async getUser(id: number): Promise<ApiUser> {
    const response = await this.getUserResponse(id);
    return parseApiResponse(response, ApiUserSchema);
  }

  /** Sends an authenticated user lookup and returns its unparsed response. */
  async getUserResponse(id: number): Promise<APIResponse> {
    return this.request.get(`/api/users/${id}`, { headers: this.headers });
  }

  /** Returns the HTTP status for a user lookup, including expected 404s. */
  async getUserStatus(id: number): Promise<number> {
    const response = await this.getUserResponse(id);
    return response.status();
  }

  /** Creates a user and validates the API's 201 response, which is the full user record. */
  async createUser(data: NewUserWithProfile): Promise<ApiUser> {
    const response = await this.createUserResponse(data);
    return parseApiResponse(response, ApiUserRecordSchema, 201);
  }

  /** Sends an authenticated create request and returns its unparsed response. */
  async createUserResponse(data: Partial<NewUserWithProfile>): Promise<APIResponse> {
    return this.request.post('/api/users', {
      data,
      headers: this.headers,
    });
  }

  /** Creates every user in one request and validates the API's 201 response. */
  async bulkAddUsers(users: readonly NewUserData[]): Promise<ApiUser[]> {
    const response = await this.bulkAddUsersResponse(users);
    return parseApiResponse(response, ApiUsersSchema, 201);
  }

  /** Sends an authenticated bulk-create request and returns its unparsed response. */
  async bulkAddUsersResponse(users: readonly Partial<NewUserData>[]): Promise<APIResponse> {
    return this.request.post('/api/users/bulk', { data: users, headers: this.headers });
  }

  /**
   * Restores the seeded data in this client's workspace, deleting every user added since. Tests
   * that share the workspace would lose their users, so only the serial `api-destructive` project
   * may call it.
   */
  async resetData(): Promise<string> {
    const response = await this.request.put('/api/users/reset-data', { headers: this.headers });
    const { message } = await parseApiResponse(response, ApiMessageSchema);
    return message;
  }

  /** Updates supplied fields and validates the returned user. */
  async updateUser(id: number, data: Partial<NewUserWithProfile>): Promise<ApiUser> {
    const response = await this.updateUserResponse(id, data);
    return parseApiResponse(response, ApiUserSchema);
  }

  /** Sends an authenticated update request and returns its unparsed response. */
  async updateUserResponse(id: number, data: Partial<NewUserWithProfile>): Promise<APIResponse> {
    return this.request.put(`/api/users/${id}`, {
      data,
      headers: this.headers,
    });
  }

  /** Deletes a user and requires the documented 204 response. */
  async deleteUser(id: number) {
    const response = await this.deleteUserResponse(id);
    assertApiStatus(response, 204);
  }

  /** Sends an authenticated delete request and returns its unparsed response. */
  async deleteUserResponse(id: number): Promise<APIResponse> {
    return this.request.delete(`/api/users/${id}`, { headers: this.headers });
  }

  /**
   * Deletes every user whose email exactly matches one of the given emails.
   * Used to clean up after create calls whose response cannot be trusted to list what was saved.
   */
  async deleteUsersByEmail(emails: readonly string[]) {
    for (const email of emails) {
      const response = await this.searchUsersResponse({ email });
      if (response.status() === 204) {
        continue;
      }
      const matches = await parseApiResponse(response, ApiUsersSchema);
      for (const user of matches.filter((match) => match.email === email)) {
        await this.deleteUserIfPresent(user.id);
      }
    }
  }

  /** Cleans up a user while tolerating a prior successful deletion. */
  async deleteUserIfPresent(id: number) {
    const response = await this.deleteUserResponse(id);
    if (![204, 404].includes(response.status())) {
      assertApiStatus(response, 204);
    }
  }

  /** Sends an authenticated reset-data request and returns its unparsed response. */
  async resetDataResponse(): Promise<APIResponse> {
    return this.request.put('/api/users/reset-data', { headers: this.headers });
  }

  /** Requests users as CSV and returns the unparsed response. */
  async exportUsersResponse(params: ExportParams = {}): Promise<APIResponse> {
    return this.request.get('/api/users/export', { headers: this.headers, params });
  }

  /** Sends a CSV file as the body, as `text/csv` unless another content type is given. */
  async importUsersResponse(csv: string, contentType = 'text/csv'): Promise<APIResponse> {
    return this.request.post('/api/users/import', {
      headers: { ...this.headers, 'Content-Type': contentType },
      data: csv,
    });
  }

  /** Sends a bulk-delete request with any body and returns the unparsed response. */
  async bulkDeleteUsersResponse(body: unknown): Promise<APIResponse> {
    return this.request.post('/api/users/bulk-delete', { headers: this.headers, data: body });
  }
}
