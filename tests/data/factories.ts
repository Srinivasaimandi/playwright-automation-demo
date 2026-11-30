import { randomUUID } from 'node:crypto';
import type { NewUserData } from './users.ts';

/** Creates distinct user data from a template for an isolated test. */
export function createUniqueUserData(template: NewUserData): NewUserData {
  const uniqueId = randomUUID();

  return {
    ...template,
    name: `Playwright ${uniqueId.slice(0, 8)}`,
    email: `${uniqueId}@example.test`,
    username: `pw_${uniqueId.replaceAll('-', '')}`,
  };
}

/** Returns a 6-digit code that differs from the given one, to submit as a wrong sign-in code. */
export function createWrongCode(code: string): string {
  return String((Number(code) + 1) % 1_000_000).padStart(6, '0');
}
