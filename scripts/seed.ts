/** Fills the `dev` database with sample data. It deletes what is there. */
import { withDb } from "@/db/client";
import { DEFAULT_TIME_ZONE, localNow } from "@/lib/dates";
import { reportFailure } from "./report";
import { seedDatabase } from "./seed-data";
import { seedTarget } from "./seed-guard";

async function main() {
  const url = seedTarget();
  const { day } = localNow(DEFAULT_TIME_ZONE);
  const data = await withDb((db) => seedDatabase(db, day), url);
  console.log(
    `Seeded: ${data.phases.length} phases, ${data.sessions.length} sessions, ${data.completions.length} completions.`,
  );
}

main().catch((error: unknown) => reportFailure("Seed failed", error));
