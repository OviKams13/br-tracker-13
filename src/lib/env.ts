/**
 * Validation of the environment variables. Read them when they are needed, never
 * at import time: CI builds the app without any database variable.
 *
 * Error messages name the variable and never show its value.
 */
import { z } from "zod";

export type EnvSource = Record<string, string | undefined>;

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: "must be set to a postgres:// connection string",
});

const databaseSchema = z.object({ DATABASE_URL: postgresUrl });
const migrationSchema = z.object({ DATABASE_URL_UNPOOLED: postgresUrl });

function parseEnv<T>(schema: z.ZodType<T>, source: EnvSource): T {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `${issue.path.join(".")} ${issue.message}`,
  );
  throw new Error(`Invalid environment: ${problems.join("; ")}`);
}

/** What the app needs: the pooled connection. */
export function databaseEnv(source: EnvSource = process.env) {
  return parseEnv(databaseSchema, source);
}

/** What the migrations need: the direct connection. */
export function migrationEnv(source: EnvSource = process.env) {
  return parseEnv(migrationSchema, source);
}

const accessSchema = z.object({
  ACCESS_CODE: z
    .string({ error: "must be set" })
    .min(16, "must have at least 16 characters"),
  ACCESS_COOKIE_SECRET: z
    .string({ error: "must be set" })
    .min(32, "must have at least 32 characters"),
});

/** What the access code needs (F1). */
export function accessEnv(source: EnvSource = process.env) {
  return parseEnv(accessSchema, source);
}
