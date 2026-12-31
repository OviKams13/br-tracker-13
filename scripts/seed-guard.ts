/**
 * The seed deletes everything before writing, so it only runs on a database that
 * was explicitly named: `SEED_DATABASE_HOST` must be the host of the Neon `dev`
 * branch. Anything else, including a missing variable, is refused.
 */
import { databaseEnv, type EnvSource } from "@/lib/env";

/** The pooled and the direct host of a Neon branch differ only by `-pooler`. */
export function normaliseHost(host: string): string {
  return host
    .trim()
    .toLowerCase()
    .replace(/^([^.]+)-pooler(?=\.|$)/, "$1");
}

/** Returns the connection string the seed may use, or throws. */
export function seedTarget(source: EnvSource = process.env): string {
  if (
    source.VERCEL_ENV === "production" ||
    source.VERCEL_TARGET_ENV === "production"
  ) {
    throw new Error("The seed never runs on Production.");
  }

  const { DATABASE_URL } = databaseEnv(source);
  const allowed = source.SEED_DATABASE_HOST;
  if (!allowed?.trim()) {
    throw new Error(
      "SEED_DATABASE_HOST is not set. Add to .env.local the host of the Neon `dev` branch, copied from the Neon console.",
    );
  }
  if (
    normaliseHost(new URL(DATABASE_URL).hostname) !== normaliseHost(allowed)
  ) {
    throw new Error(
      "DATABASE_URL does not point at SEED_DATABASE_HOST: nothing was changed.",
    );
  }
  return DATABASE_URL;
}
