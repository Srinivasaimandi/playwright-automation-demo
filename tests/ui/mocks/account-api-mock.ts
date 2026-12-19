import type { Page } from '@playwright/test';
import { ApiMock } from './api-mock.ts';

/** URL matchers for the public account and test-inbox endpoints. */
const endpoints = {
  /** `POST` creates an account. */
  register: (url: URL) => url.pathname === '/api/register',
  /** `POST` asks for a password-reset email. */
  forgotPassword: (url: URL) => url.pathname === '/api/forgot-password',
  /** `GET` checks a reset token; `POST` sets the new password. */
  resetPassword: (url: URL) => url.pathname === '/api/reset-password',
  /** `GET` lists the inbox; `DELETE` empties it. */
  mail: (url: URL) => url.pathname === '/api/mail',
  /** `GET` reads one message. */
  mailMessage: (url: URL) => /^\/api\/mail\/[^/]+$/.test(url.pathname),
} as const;

export type AccountApiEndpoint = keyof typeof endpoints;

/** Network mocks for registration, password reset and the test inbox. */
export class AccountApiMock extends ApiMock<AccountApiEndpoint> {
  constructor(page: Page) {
    super(page, endpoints);
  }
}
