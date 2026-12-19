import type { Page } from '@playwright/test';
import { ApiMock } from './api-mock.ts';

/** URL matchers for the test-support timing endpoint the network settings dialog calls. */
const endpoints = {
  /** `GET` reads and `PUT` saves the workspace's delay and chaos settings. */
  timing: (url: URL) => url.pathname === '/api/test/timing',
} as const;

export type TimingApiEndpoint = keyof typeof endpoints;

/** Network mocks for the workspace timing settings. */
export class TimingApiMock extends ApiMock<TimingApiEndpoint> {
  constructor(page: Page) {
    super(page, endpoints);
  }
}
