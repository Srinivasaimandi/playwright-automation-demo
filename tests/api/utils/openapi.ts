import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { assertApiStatus } from './parse-response.ts';

/** The subset of a JSON Schema object (OpenAPI 3.0 flavour) that the contract checks compare. */
export type JsonSchemaObject = {
  $ref?: string;
  /** One type, or (in Zod's output for a nullable primitive) a list such as `['string', 'null']`. */
  type?: string | string[];
  format?: string;
  nullable?: boolean;
  writeOnly?: boolean;
  properties?: Record<string, JsonSchemaObject>;
  required?: string[];
  items?: JsonSchemaObject;
  oneOf?: JsonSchemaObject[];
  anyOf?: JsonSchemaObject[];
};

const JsonSchemaObjectSchema: z.ZodType<JsonSchemaObject> = z.lazy(() =>
  z.object({
    $ref: z.string().optional(),
    type: z.union([z.string(), z.array(z.string())]).optional(),
    format: z.string().optional(),
    nullable: z.boolean().optional(),
    writeOnly: z.boolean().optional(),
    properties: z.record(z.string(), JsonSchemaObjectSchema).optional(),
    required: z.array(z.string()).optional(),
    items: JsonSchemaObjectSchema.optional(),
    oneOf: z.array(JsonSchemaObjectSchema).optional(),
    anyOf: z.array(JsonSchemaObjectSchema).optional(),
  }),
);

const OpenApiResponseSchema = z.object({
  description: z.string().optional(),
  content: z.record(z.string(), z.object({ schema: JsonSchemaObjectSchema.optional() })).optional(),
});

const OpenApiOperationSchema = z.object({
  responses: z.record(z.string(), OpenApiResponseSchema),
  security: z.array(z.record(z.string(), z.array(z.string()))).optional(),
});

/** Validates the parts of the app's OpenAPI 3 document that the contract tests read. */
export const OpenApiDocumentSchema = z.object({
  openapi: z.string().startsWith('3.'),
  paths: z.record(z.string(), z.record(z.string(), OpenApiOperationSchema)),
  components: z.object({
    schemas: z.record(z.string(), JsonSchemaObjectSchema).optional(),
    securitySchemes: z.record(
      z.string(),
      z.object({ type: z.string(), in: z.string(), name: z.string() }),
    ),
  }),
  security: z.array(z.record(z.string(), z.array(z.string()))).optional(),
});

export type OpenApiDocument = z.infer<typeof OpenApiDocumentSchema>;

/** HTTP methods that can appear as keys under an OpenAPI path item. */
const httpMethods = new Set(['get', 'put', 'post', 'delete', 'patch', 'head', 'options']);

/**
 * Fetches the OpenAPI document the app publishes through Swagger UI.
 * The app has no raw JSON endpoint; Swagger UI embeds the document in `swagger-ui-init.js`
 * as `var options = { "swaggerDoc": { ... } }`, so it is read from there.
 */
export async function fetchOpenApiDocument(request: APIRequestContext): Promise<OpenApiDocument> {
  const response = await request.get('/api-docs/swagger-ui-init.js');
  assertApiStatus(response, 200);
  const script = await response.text();

  // The object's own lines are indented, so the first unindented closing brace ends it.
  const match = /var options = (\{[\s\S]*?\n\});?\n/.exec(script);
  if (!match) {
    throw new Error('Could not find the embedded Swagger options in /api-docs/swagger-ui-init.js');
  }
  const options = z.object({ swaggerDoc: z.unknown() }).parse(JSON.parse(match[1]));
  return OpenApiDocumentSchema.parse(options.swaggerDoc);
}

/** Lists every documented operation as `METHOD /path`. */
export function listOperations(document: OpenApiDocument): string[] {
  return Object.entries(document.paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((method) => httpMethods.has(method))
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
}

/** Looks up a documented operation by its `METHOD /path` key. */
export function getOperation(document: OpenApiDocument, operation: string) {
  const [method, path] = operation.split(' ');
  const found = document.paths[path]?.[method.toLowerCase()];
  if (!found) {
    throw new Error(`The OpenAPI document has no ${operation} operation`);
  }
  return found;
}

/**
 * Returns a documented schema with every `$ref` to `#/components/schemas/...` replaced by the
 * schema it points to, so the comparison sees the real fields.
 */
export function resolveRefs(document: OpenApiDocument, schema: JsonSchemaObject): JsonSchemaObject {
  if (schema.$ref) {
    const name = schema.$ref.replace('#/components/schemas/', '');
    const target = document.components.schemas?.[name];
    if (!target) {
      throw new Error(`The OpenAPI document has no schema for ${schema.$ref}`);
    }
    return resolveRefs(document, target);
  }

  const resolve = (child: JsonSchemaObject) => resolveRefs(document, child);
  return {
    ...schema,
    ...(schema.properties && {
      properties: Object.fromEntries(
        Object.entries(schema.properties).map(([name, child]) => [name, resolve(child)]),
      ),
    }),
    ...(schema.items && { items: resolve(schema.items) }),
    ...(schema.oneOf && { oneOf: schema.oneOf.map(resolve) }),
    ...(schema.anyOf && { anyOf: schema.anyOf.map(resolve) }),
  };
}

/**
 * Describes a schema's type as "string", "null | string", and so on. OpenAPI 3.0 marks a nullable
 * property with `nullable: true`; Zod's JSON Schema output uses `type: ['string', 'null']` for
 * primitives and `anyOf: [<schema>, { type: 'null' }]` for others.
 */
function describeType(schema: JsonSchemaObject): string {
  const types = schema.anyOf
    ? schema.anyOf.flatMap((option) => option.type ?? 'unknown')
    : [schema.type ?? 'undefined'].flat();
  if (schema.nullable) types.push('null');
  return [...new Set(types)].sort().join(' | ');
}

/**
 * Whether a documented property is only ever sent, never returned. The API documents `password`
 * on the User schema for requests but never returns it, so a response schema need not model it.
 */
function isWriteOnly(schema: JsonSchemaObject) {
  return schema.writeOnly === true || schema.format === 'password';
}

/**
 * Compares a documented JSON response schema with the Zod schema the tests validate against.
 * Returns readable differences; an empty list means the two agree.
 * Every documented property (except write-only ones) must exist in the Zod schema with the same
 * type and nullability, and every property the Zod schema requires must be documented.
 * A documented `oneOf` agrees when any one of its alternatives does. Resolve `$ref`s first with
 * `resolveRefs`.
 */
export function compareWithZodSchema(documented: JsonSchemaObject, schema: z.ZodType): string[] {
  if (documented.oneOf) {
    const results = documented.oneOf.map((option) => compareWithZodSchema(option, schema));
    return results.some((differences) => differences.length === 0)
      ? []
      : results.flatMap((differences, index) =>
          differences.map((difference) => `oneOf[${index}]: ${difference}`),
        );
  }

  const expected = JsonSchemaObjectSchema.parse(z.toJSONSchema(schema));
  const differences: string[] = [];

  if (describeType(documented) !== describeType(expected)) {
    differences.push(
      `type is "${describeType(documented)}" in the document, "${describeType(expected)}" in the test`,
    );
  }

  const documentedProperties = documented.properties ?? {};
  const expectedProperties = expected.properties ?? {};

  for (const [name, property] of Object.entries(documentedProperties)) {
    const testProperty = expectedProperties[name];
    if (!testProperty) {
      if (!isWriteOnly(property)) {
        differences.push(`documented property "${name}" is not in the test schema`);
      }
    } else if (describeType(property) !== describeType(testProperty)) {
      differences.push(
        `property "${name}" is "${describeType(property)}" in the document, "${describeType(testProperty)}" in the test`,
      );
    }
  }

  for (const name of expected.required ?? []) {
    if (!(name in documentedProperties)) {
      differences.push(`required test property "${name}" is not documented`);
    }
  }

  return differences;
}
