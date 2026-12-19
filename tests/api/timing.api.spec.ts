import { parseApiResponse } from './utils/parse-response.ts';
import { ApiValidationErrorSchema } from './utils/schemas.ts';
import { delayAppliedHeader } from './utils/timing-api-client.ts';
import { expect, test } from './fixtures.ts';

/** A cheap authenticated endpoint that the timing middleware covers. */
const usersCountPath = '/api/users/count';

/** The error the API returns for a delay it cannot apply. */
const invalidDelayMessage =
  'delay must be milliseconds from 0 to 30000, or a range such as 500-3000';

/** Contract coverage for slow responses on request: x-delay, ?delay= and saved workspace timing. */
test.describe('Timing API', { tag: ['@api', '@timing'] }, () => {
  test('x-delay and ?delay= report X-Delay-Applied, including ranges and the cap', async ({
    timingApi,
  }) => {
    await test.step('a fixed x-delay header holds the response for that many milliseconds', async () => {
      const response = await timingApi.getWithDelay(usersCountPath, { header: '200' });
      expect(response.status()).toBe(200);
      expect(response.headers()[delayAppliedHeader]).toBe('200');
    });

    await test.step('the ?delay= parameter works the same way', async () => {
      const response = await timingApi.getWithDelay(usersCountPath, { query: '150' });
      expect(response.status()).toBe(200);
      expect(response.headers()[delayAppliedHeader]).toBe('150');
    });

    await test.step('the header wins over the query parameter', async () => {
      const response = await timingApi.getWithDelay(usersCountPath, {
        header: '100',
        query: '300',
      });
      expect(response.status()).toBe(200);
      expect(response.headers()[delayAppliedHeader]).toBe('100');
    });

    await test.step('a range applies a delay between its bounds', async () => {
      const response = await timingApi.getWithDelay(usersCountPath, { header: '100-300' });
      expect(response.status()).toBe(200);
      const applied = Number(response.headers()[delayAppliedHeader]);
      expect(applied).toBeGreaterThanOrEqual(100);
      expect(applied).toBeLessThanOrEqual(300);
    });

    await test.step('a zero or "off" delay holds nothing back and sends no header', async () => {
      for (const header of ['0', 'off']) {
        const response = await timingApi.getWithDelay(usersCountPath, { header });
        expect(response.status()).toBe(200);
        expect(response.headers()).not.toHaveProperty(delayAppliedHeader);
      }
    });

    await test.step('delays over the 30 second cap, reversed ranges and text are rejected', async () => {
      const rejected = [
        { header: '30001' },
        { query: '30001' },
        { header: '100-30001' },
        { header: '300-100' },
        { header: 'slow' },
      ];
      for (const delay of rejected) {
        const response = await timingApi.getWithDelay(usersCountPath, delay);
        const error = await parseApiResponse(response, ApiValidationErrorSchema, 400);
        expect(error, JSON.stringify(delay)).toEqual({
          field: 'delay',
          message: invalidDelayMessage,
        });
        expect(response.headers()).not.toHaveProperty(delayAppliedHeader);
      }
    });
  });

  test('PUT /api/test/timing applies to users calls but not to /api/me or /api/test/*', async ({
    timingApi,
  }) => {
    const saved = await timingApi.setTiming({ delay: 150 });
    expect(saved).toMatchObject({ delay: '150', chaos: 0 });

    await test.step('users calls are held back by the saved delay', async () => {
      const response = await timingApi.getWithDelay('/api/users');
      expect(response.status()).toBe(200);
      expect(response.headers()[delayAppliedHeader]).toBe('150');
    });

    await test.step('a request’s own x-delay takes precedence over the saved delay', async () => {
      const response = await timingApi.getWithDelay(usersCountPath, { header: '0' });
      expect(response.status()).toBe(200);
      expect(response.headers()).not.toHaveProperty(delayAppliedHeader);
    });

    await test.step('/api/me and the test-support endpoints are never slowed down', async () => {
      for (const path of ['/api/me', '/api/test/timing', '/api/test/workspace']) {
        const response = await timingApi.getWithDelay(path);
        expect(response.status(), path).toBe(200);
        expect(response.headers(), path).not.toHaveProperty(delayAppliedHeader);
      }
    });

    await test.step('turning the delay off stops holding users calls back', async () => {
      await expect(timingApi.turnOff()).resolves.toMatchObject({ delay: null, chaos: 0 });
      const response = await timingApi.getWithDelay('/api/users');
      expect(response.status()).toBe(200);
      expect(response.headers()).not.toHaveProperty(delayAppliedHeader);
    });
  });
});
