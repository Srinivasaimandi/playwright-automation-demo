import type { z } from 'zod';
import { expect, test } from './fixtures.ts';
import type { OpenApiDocument } from './utils/openapi.ts';
import {
  compareWithZodSchema,
  fetchOpenApiDocument,
  getOperation,
  listOperations,
  resolveRefs,
} from './utils/openapi.ts';
import {
  ApiBulkDeleteResultSchema,
  ApiErrorSchema,
  ApiImportErrorSchema,
  ApiImportResultSchema,
  ApiMessageSchema,
  ApiSessionSchema,
  ApiUserRecordSchema,
  ApiValidationErrorSchema,
} from './utils/schemas.ts';
import { usersApiOperations } from './utils/users-api-client.ts';

/**
 * The Zod schema the suite validates each documented JSON response with, keyed `METHOD /path STATUS`.
 * Every response of an operation the API client calls that the OpenAPI document gives a JSON
 * schema must appear here.
 */
const responseSchemas: Record<string, z.ZodType> = {
  'POST /login 200': ApiSessionSchema,
  'POST /login 401': ApiErrorSchema,
  'GET /users 400': ApiValidationErrorSchema,
  'POST /users 201': ApiUserRecordSchema,
  'POST /users 400': ApiValidationErrorSchema,
  'POST /users/bulk 400': ApiValidationErrorSchema,
  'PUT /users/{id} 400': ApiValidationErrorSchema,
  'PUT /users/reset-data 200': ApiMessageSchema,
  'PUT /users/reset-data 500': ApiErrorSchema,
  'POST /users/import 201': ApiImportResultSchema,
  'POST /users/import 400': ApiImportErrorSchema,
  'POST /users/bulk-delete 200': ApiBulkDeleteResultSchema,
};

/**
 * Non-authentication statuses the suite has seen each operation return. 401 for a missing or
 * invalid API key is left out: the document declares that through its global security scheme.
 */
const observedStatuses: Record<(typeof usersApiOperations)[number], string[]> = {
  'POST /login': ['200', '401'],
  'POST /logout': ['204'],
  'GET /users': ['200', '204'],
  'POST /users': ['201', '400'],
  'GET /users/search': ['200', '204'],
  'GET /users/count': ['200'],
  'PUT /users/reset-data': ['200'],
  'POST /users/bulk': ['201', '400'],
  'GET /users/{id}': ['200', '404'],
  'PUT /users/{id}': ['200', '404'],
  'DELETE /users/{id}': ['204', '403', '404'],
  'GET /users/export': ['200', '400'],
  'POST /users/import': ['201', '400', '415'],
  'POST /users/bulk-delete': ['200', '400', '403', '404'],
};

/** The 403 a viewer's key gets for every write (`tests/api/users.api.spec.ts`, "as a viewer"). */
const viewerWriteOperations = [
  'POST /users',
  'POST /users/bulk',
  'PUT /users/{id}',
  'DELETE /users/{id}',
  'POST /users/bulk-delete',
  'POST /users/import',
  'PUT /users/reset-data',
] as const;

/** Checks the published OpenAPI document against the clients and schemas the suite relies on. */
test.describe('Users API OpenAPI contract', { tag: ['@api', '@contract'] }, () => {
  let document: OpenApiDocument;

  test.beforeEach(async ({ request }) => {
    document = await fetchOpenApiDocument(request);
  });

  // The API documents many operations the suite does not call (registration, mail, CSV import,
  // test support...), so this checks one direction: nothing the client calls is undocumented.
  test('documents every operation the API client calls', () => {
    expect(listOperations(document)).toEqual(expect.arrayContaining([...usersApiOperations]));
  });

  test('documents POST /login as not needing an API key', () => {
    expect(getOperation(document, 'POST /login').security).toEqual([]);
  });

  test('documents the x-api-key header the clients authenticate with', () => {
    expect(document.components.securitySchemes.ApiKeyAuth).toMatchObject({
      type: 'apiKey',
      in: 'header',
      name: 'x-api-key',
    });
    expect(document.security).toContainEqual({ ApiKeyAuth: [] });
  });

  test('gives every documented JSON response of the client operations a test schema', () => {
    const documented = [...usersApiOperations].flatMap((operation) =>
      Object.entries(getOperation(document, operation).responses)
        .filter(([, response]) => response.content?.['application/json']?.schema)
        .map(([status]) => `${operation} ${status}`),
    );

    expect(documented.sort()).toEqual(Object.keys(responseSchemas).sort());
  });

  test('describes each documented response with the same fields as the test schema', () => {
    for (const [key, schema] of Object.entries(responseSchemas)) {
      const [method, path, status] = key.split(' ');
      const documented = getOperation(document, `${method} ${path}`).responses[status]?.content?.[
        'application/json'
      ]?.schema;

      expect(documented, `${key} has no documented JSON schema`).toBeDefined();
      expect(compareWithZodSchema(resolveRefs(document, documented!), schema), key).toEqual([]);
    }
  });

  test('documents every status the API returns', () => {
    const undocumented = Object.entries(observedStatuses).flatMap(([operation, statuses]) => {
      const documented = Object.keys(getOperation(document, operation).responses);
      return statuses
        .filter((status) => !documented.includes(status))
        .map((status) => `${operation} ${status}`);
    });

    expect(undocumented).toEqual([]);
  });

  /** Expected behaviour the app does not implement yet; each test passes once its defect is fixed. */
  test.describe('known app defects', () => {
    test.fail(
      'documents the 403 a viewer gets for every write',
      {
        annotation: {
          type: 'app-defect',
          description:
            'POST /users, POST /users/bulk, POST /users/import and PUT /users/reset-data return 403 READ_ONLY for a viewer key, but their OpenAPI responses list no 403',
        },
      },
      () => {
        const undocumented = viewerWriteOperations.filter(
          (operation) => !Object.keys(getOperation(document, operation).responses).includes('403'),
        );

        expect(undocumented).toEqual([]);
      },
    );
  });
});
