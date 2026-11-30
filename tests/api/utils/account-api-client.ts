import type { APIRequestContext } from '@playwright/test';
import type { NewUserData } from '../../data/users.ts';
import { parseApiResponse } from './parse-response.ts';
import type { ApiUser } from './schemas.ts';
import { ApiMailSchema, ApiRegistrationSchema } from './schemas.ts';

/** Subject of the email that carries a two-step sign-in code. */
const signInCodeSubject = 'Your Users App sign-in code';

/** A self-registration request; `twoFactor` turns on two-step verification for the account. */
export type RegistrationData = NewUserData & Readonly<{ twoFactor?: boolean }>;

/**
 * Public account endpoints (registration and the test inbox) for one workspace. They need no API
 * key, so tests can set up sign-in scenarios without the configured login credentials.
 */
export class AccountApiClient {
  private readonly request: APIRequestContext;
  private readonly headers: Readonly<Record<string, string>>;
  /** The workspace (private copy of the users) every call works on. */
  readonly workspace: string;

  constructor(request: APIRequestContext, workspace: string) {
    this.request = request;
    this.workspace = workspace;
    this.headers = { 'x-workspace': workspace };
  }

  /** Registers a user in this workspace and returns the validated record. */
  async register(data: RegistrationData): Promise<ApiUser> {
    const response = await this.request.post('/api/register', { headers: this.headers, data });
    const { user } = await parseApiResponse(response, ApiRegistrationSchema, 201);
    return user;
  }

  /** Returns the code from the newest sign-in code email sent to this address. */
  async latestSignInCode(email: string): Promise<string> {
    const response = await this.request.get('/api/mail', {
      headers: this.headers,
      params: { to: email },
    });
    const messages = await parseApiResponse(response, ApiMailSchema);
    const code = messages.find((message) => message.subject === signInCodeSubject)?.code;
    if (!code) {
      throw new Error(`No sign-in code email was sent to ${email}`);
    }
    return code;
  }
}
