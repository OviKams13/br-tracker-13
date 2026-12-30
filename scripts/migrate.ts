/** Applies the pending migrations of `drizzle/` (D-13). */
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { migrationEnv } from "@/lib/env";
import { reportFailure } from "./report";

async function main() {
  const { DATABASE_URL_UNPOOLED } = migrationEnv();
  const pool = new Pool({ connectionString: DATABASE_URL_UNPOOLED });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    console.log("Migrations applied.");
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => reportFailure("Migration failed", error));
