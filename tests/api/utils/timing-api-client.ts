import type { APIRequestContext, APIResponse } from '@playwright/test';
import { parseApiResponse } from './parse-response.ts';
import type { ApiTimingSettings } from './schemas.ts';
import { ApiTimingSettingsSchema } from './schemas.ts';

/** The body of `PUT /api/test/timing`; a missing field turns that setting off. */
export type TimingSettingsInput = Readonly<{
  delay?: number | string | null;
  chaos?: number | boolean | string | null;
}>;

/** How a single request asks for a delay: the `x-delay` header, the `?delay=` parameter, or both. */
export type RequestedDelay = Readonly<{ header?: string; query?: string }>;

/** Response header naming how many milliseconds the server held a response back. */
export const delayAppliedHeader = 'x-delay-applied';

/**
 * The timing test-support endpoints (saved delay and chaos per workspace) and per-request delays,
 * for one API key and so one workspace.
 */
export class TimingApiClient {
  private readonly request: APIRequestContext;
  private readonly headers: Readonly<Record<string, string>>;

  constructor(request: APIRequestContext, apiKey: string) {
    this.request = request;
    this.headers = { 'x-api-key': apiKey };
  }

  /** Returns the workspace's saved timing settings. */
  async getTiming(): Promise<ApiTimingSettings> {
    return parseApiResponse(await this.getTimingResponse(), ApiTimingSettingsSchema);
  }

  /** Sends `GET /api/test/timing` and returns its unparsed response. */
  async getTimingResponse(): Promise<APIResponse> {
    return this.request.get('/api/test/timing', { headers: this.headers });
  }

  /** Saves a delay and chaos rate for every later API call in the workspace. */
  async setTiming(settings: TimingSettingsInput): Promise<ApiTimingSettings> {
    const response = await this.request.put('/api/test/timing', {
      headers: this.headers,
      data: settings,
    });
    return parseApiResponse(response, ApiTimingSettingsSchema);
  }

  /** Turns the saved delay and chaos mode off again. */
  async turnOff(): Promise<ApiTimingSettings> {
    return this.setTiming({ delay: null, chaos: null });
  }

  /**
   * Sends an authenticated `GET` to an API path, asking for a delay with the `x-delay` header,
   * the `?delay=` parameter, or both, and returns the unparsed response.
   */
  async getWithDelay(path: string, delay: RequestedDelay = {}): Promise<APIResponse> {
    return this.request.get(path, {
      headers:
        delay.header === undefined ? this.headers : { ...this.headers, 'x-delay': delay.header },
      params: delay.query === undefined ? undefined : { delay: delay.query },
    });
  }
}
