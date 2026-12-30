/** The contribution activity (F9): the days where something happened. */
import { and, desc, eq, gte, lte } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions, phases, sessions } from "@/db/schema";
import { ACTIVITY_PAGE } from "@/lib/overview-url";
import { type Change, getChangeHistory } from "./overview";

export type ActivityCheck = {
  id: string;
  name: string;
  color: number;
  /** `YYYY-MM-DD HH:MM:SS`; null if unknown */
  doneAt: string | null;
};

export type ActivityDay = {
  day: string;
  changes: Change[];
  /** Null = no session checked that day */
  phaseName: string | null;
  /** Latest first, the ones without a time last */
  checks: ActivityCheck[];
};

export type Activity = { days: ActivityDay[]; hasMore: boolean };

/** Latest first; a session without a time comes after all the others. */
function latestFirst(a: ActivityCheck, b: ActivityCheck): number {
  if (a.doneAt === b.doneAt) return 0;
  if (a.doneAt === null) return 1;
  if (b.doneAt === null) return -1;
  return a.doneAt < b.doneAt ? 1 : -1;
}

/**
 * The newest `pages` × 10 days with a check or a phase change, up to today.
 * A change planned for later shows on its day.
 */
export async function getActivity(
  db: Db,
  today: string,
  pages = 1,
): Promise<Activity> {
  const wanted = pages * ACTIVITY_PAGE;
  const changes = await getChangeHistory(db, today);
  // One more than wanted tells whether there is a next page.
  const checkedDays = await db
    .selectDistinct({ day: completions.day })
    .from(completions)
    .where(lte(completions.day, today))
    .orderBy(desc(completions.day))
    .limit(wanted + 1);

  const all = [
    ...new Set([
      ...checkedDays.map((row) => row.day),
      ...changes.map((change) => change.effectiveDay),
    ]),
  ]
    .sort()
    .reverse();
  const shown = all.slice(0, wanted);
  if (shown.length === 0) return { days: [], hasMore: false };

  const checks = await db
    .select({
      id: completions.id,
      day: completions.day,
      doneAt: completions.doneAt,
      name: sessions.name,
      color: sessions.color,
      phaseName: phases.name,
    })
    .from(completions)
    .innerJoin(sessions, eq(sessions.id, completions.sessionId))
    .innerJoin(phases, eq(phases.id, sessions.phaseId))
    .where(
      and(
        gte(completions.day, shown[shown.length - 1]),
        lte(completions.day, today),
      ),
    )
    // The order of the list, for sessions with the same time or none.
    .orderBy(sessions.position);

  const byDay = Map.groupBy(checks, (c) => c.day);
  return {
    hasMore: all.length > wanted,
    days: shown.map((day) => {
      const done = byDay.get(day) ?? [];
      return {
        day,
        changes: changes.filter((c) => c.effectiveDay === day),
        phaseName: done[0]?.phaseName ?? null,
        checks: done
          .map(({ id, name, color, doneAt }) => ({ id, name, color, doneAt }))
          .sort(latestFirst),
      };
    }),
  };
}
