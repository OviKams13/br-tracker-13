import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { databaseEnv } from "@/lib/env";
import * as schema from "./schema";

/** Fits both the Neon database and the PGlite database of the tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Opens a pool, runs `work`, closes the pool. The Neon driver uses WebSockets,
 * which must not outlive the request that opened them.
 */
export async function withDb<T>(
  work: (db: Db) => Promise<T>,
  connectionString: string = databaseEnv().DATABASE_URL,
): Promise<T> {
  const pool = new Pool({ connectionString });
  try {
    return await work(drizzle(pool, { schema }));
  } finally {
    await pool.end();
  }
}
