/** Read side of the contribution graph: loads the rows, `lib/` does the sums. */
import type { Db } from "@/db/client";
import { completions, phases, sessions } from "@/db/schema";
import { viewRange } from "@/lib/graph";
import {
  daysBetween,
  type GraphDay,
  graphYears,
  type History,
  type Past,
  pastFigures,
} from "@/lib/stats";

export type GraphView = {
  today: string;
  /** Null = the last 12 months */
  year: number | null;
  years: number[];
  days: GraphDay[];
  /** Today, also when the year shown does not hold it */
  todayDay: GraphDay;
  /** The whole history before today, whatever the year shown */
  past: Past;
};

/** All the rows: about 2,500 checks a year. */
export async function readHistory(db: Db): Promise<History> {
  return {
    phases: await db
      .select({
        id: phases.id,
        startDate: phases.startDate,
        endDate: phases.endDate,
      })
      .from(phases),
    sessions: await db
      .select({
        id: sessions.id,
        phaseId: sessions.phaseId,
        activeFrom: sessions.activeFrom,
        activeTo: sessions.activeTo,
      })
      .from(sessions),
    checks: await db
      .select({ sessionId: completions.sessionId, day: completions.day })
      .from(completions),
  };
}

/** `requested` comes from the address: anything but a listed year is ignored. */
export async function getGraphView(
  db: Db,
  today: string,
  requested?: unknown,
): Promise<GraphView> {
  const history = await readHistory(db);
  const years = graphYears(history.phases, today);
  const year = years.find((y) => String(y) === requested) ?? null;
  const { from, to } = viewRange(today, year);
  return {
    today,
    year,
    years,
    days: daysBetween(history, from, to),
    todayDay: daysBetween(history, today, today)[0],
    past: pastFigures(history, today),
  };
}
