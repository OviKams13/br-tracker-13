/** All the rows of the app: about 2,500 checks a year. */
import type { Db } from "@/db/client";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import type { AppData } from "@/lib/app-data";

export async function readData(db: Db): Promise<AppData> {
  return {
    phases: await db.select().from(phases),
    sessions: await db.select().from(sessions),
    checks: await db
      .select({
        id: completions.id,
        sessionId: completions.sessionId,
        day: completions.day,
        doneAt: completions.doneAt,
      })
      .from(completions),
    changes: await db.select().from(phaseChanges),
  };
}
