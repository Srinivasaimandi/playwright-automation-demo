import { z } from 'zod';

/**
 * Validates the session returned by the login endpoint: the API key and the workspace (private copy
 * of the users) that the key works on.
 */
export const ApiSessionSchema = z.object({
  apiKey: z.string().min(1),
  workspace: z.string().min(1),
  expiresAt: z.string().min(1),
});

/** Validates the message returned for API errors, with an optional machine-readable code. */
export const ApiErrorSchema = z.object({
  message: z.string().min(1),
  code: z.string().optional(),
  error: z.string().optional(),
});

/** Validates a 400 validation error; `field` names the field at fault, when there is one. */
export const ApiValidationErrorSchema = z.object({
  message: z.string().min(1),
  field: z.string().nullable().optional(),
});

/** Validates user fields consumed by tests; unmodeled response fields are stripped. */
export const ApiUserSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string().min(1),
  email: z.string().email(),
  username: z.string().min(1),
});

/**
 * Validates a full user record as the REST API returns it, profile fields included.
 * The password is never returned, so it is not modelled.
 */
export const ApiUserRecordSchema = ApiUserSchema.extend({
  role: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  status: z.string().optional(),
  skills: z.array(z.string()).optional(),
  dateOfBirth: z.string().nullable().optional(),
  experience: z.number().int().nonnegative().optional(),
  bio: z.string().optional(),
  avatar: z.string().nullable().optional(),
  access: z.enum(['admin', 'viewer']).optional(),
  twoFactor: z.boolean().optional(),
});

/** Validates list responses from user endpoints. */
export const ApiUsersSchema = z.array(ApiUserSchema);

/** Validates the count response returned by the users API. */
export const ApiUserCountSchema = z.object({
  count: z.number().int().nonnegative(),
});

/** Public user shape inferred from the runtime response schema. */
export type ApiUser = z.infer<typeof ApiUserSchema>;

/** Validates endpoints that answer with only a confirmation message, such as data reset. */
export const ApiMessageSchema = z.object({
  message: z.string().min(1),
});

/** Validates one entry of a GraphQL `errors` array. */
export const GraphqlErrorSchema = z.object({
  message: z.string().min(1),
  extensions: z.object({ code: z.string().min(1) }).optional(),
});

/** Validates the GraphQL response envelope returned for every operation. */
export const GraphqlResponseSchema = z.object({
  data: z.record(z.string(), z.unknown()).nullable().optional(),
  errors: z.array(GraphqlErrorSchema).optional(),
});

/** Public GraphQL error shape inferred from the runtime response schema. */
export type GraphqlError = z.infer<typeof GraphqlErrorSchema>;

/** Validates the answer to self-registration: the new user and the workspace they belong to. */
export const ApiRegistrationSchema = z.object({
  workspace: z.string().min(1),
  user: ApiUserRecordSchema,
});

/** Validates one message in a workspace's inbox; `code` is set on sign-in code emails. */
export const ApiMailMessageSchema = z.object({
  id: z.string().min(1),
  to: z.string().min(1),
  subject: z.string().min(1),
  code: z.string().nullable(),
  sentAt: z.string().min(1),
});

/** Validates the inbox listing, newest message first. */
export const ApiMailSchema = z.array(ApiMailMessageSchema);
