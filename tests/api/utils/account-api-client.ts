import type { APIRequestContext } from '@playwright/test';
import type { NewUserData } from '../../data/users.ts';
import { parseApiResponse } from './parse-response.ts';
import type { ApiMail, ApiUser } from './schemas.ts';
import { ApiMailSchema, ApiRegistrationSchema } from './schemas.ts';

/** Subject of the email that carries a two-step sign-in code. */
export const signInCodeSubject = 'Your Users App sign-in code';

/** Subject of the email that carries a password-reset link. */
export const passwordResetSubject = 'Reset your Users App password';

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

  /** Returns the messages in this workspace's inbox, newest first, optionally only those to one address. */
  async inbox(to?: string): Promise<ApiMail[]> {
    const response = await this.request.get('/api/mail', {
      headers: this.headers,
      params: to === undefined ? undefined : { to },
    });
    return parseApiResponse(response, ApiMailSchema);
  }

  /** Asks for a password-reset email, which the app answers the same way for unknown addresses. */
  async requestPasswordReset(email: string): Promise<void> {
    const response = await this.request.post('/api/forgot-password', {
      headers: this.headers,
      data: { email },
    });
    if (response.status() !== 200) {
      throw new Error(`POST /api/forgot-password returned ${response.status()}`);
    }
  }

  /** Asks for a password-reset email and returns the link in it. */
  async requestPasswordResetLink(email: string): Promise<string> {
    await this.requestPasswordReset(email);
    const messages = await this.inbox(email);
    const link = messages.find((message) => message.subject === passwordResetSubject)?.link;
    if (!link) {
      throw new Error(`No password-reset email was sent to ${email}`);
    }
    return link;
  }

  /** Starts a password sign-in, which emails a code when the account has two-step verification on. */
  async startSignIn(username: string, password: string): Promise<void> {
    const response = await this.request.post('/api/login', {
      headers: this.headers,
      data: { username, password },
    });
    if (!response.ok()) {
      throw new Error(`POST /api/login returned ${response.status()}`);
    }
  }

  /** Returns the code from the newest sign-in code email sent to this address. */
  async latestSignInCode(email: string): Promise<string> {
    const messages = await this.inbox(email);
    const code = messages.find((message) => message.subject === signInCodeSubject)?.code;
    if (!code) {
      throw new Error(`No sign-in code email was sent to ${email}`);
    }
    return code;
  }
}
