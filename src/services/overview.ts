/** Read side of the Overview and Phases pages. */
import { and, count, desc, eq, isNull, lte, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { diffDays } from "@/lib/dates";
import type { ChangeType } from "@/lib/phase-rules";
import type { PhaseRow } from "./phases";
import {
  checkedSessionIds,
  listOpenSessions,
  listSessions,
  type SessionRow,
} from "./sessions";

export type PhaseSummary = PhaseRow & {
  /** Sessions checked in the whole phase */
  completed: number;
  /** The list of the day that fits: today, its first day or its last day */
  list: SessionRow[];
};

export type ActivePhase = PhaseSummary & {
  /** 1 on the first day; 0 for a planned phase */
  dayNumber: number;
  /** What the editor starts from, with the check of today (E-02) */
  open: (SessionRow & { checkedToday: boolean })[];
};

export type Change = {
  id: string;
  type: ChangeType;
  effectiveDay: string;
  oldName: string | null;
  newName: string | null;
};

export type PhasesView = {
  current: ActivePhase | null;
  planned: ActivePhase | null;
  past: PhaseSummary[];
};

export async function getPhasesView(
  db: Db,
  today: string,
): Promise<PhasesView> {
  const rows = await db.select().from(phases).orderBy(desc(phases.startDate));
  const totals = await db
    .select({ phaseId: sessions.phaseId, total: count() })
    .from(completions)
    .innerJoin(sessions, eq(sessions.id, completions.sessionId))
    .groupBy(sessions.phaseId);
  const completed = new Map(totals.map((t) => [t.phaseId, t.total]));

  const view: PhasesView = { current: null, planned: null, past: [] };
  for (const phase of rows) {
    const summary = async (day: string): Promise<PhaseSummary> => ({
      ...phase,
      completed: completed.get(phase.id) ?? 0,
      list: await listSessions(db, phase.id, day),
    });

    if (phase.endDate !== null && phase.endDate < today) {
      view.past.push(await summary(phase.endDate));
      continue;
    }
    const planned = phase.startDate > today;
    const checked = await checkedSessionIds(db, phase.id, today);
    const open = await listOpenSessions(db, phase.id);
    view[planned ? "planned" : "current"] = {
      ...(await summary(planned ? phase.startDate : today)),
      dayNumber: planned ? 0 : diffDays(phase.startDate, today) + 1,
      open: open.map((row) => ({ ...row, checkedToday: checked.has(row.id) })),
    };
  }
  return view;
}

/**
 * The change history, newest first. A change planned for later shows on its day,
 * and never if the phase ends before it.
 */
export function getChangeHistory(db: Db, today: string): Promise<Change[]> {
  return db
    .select({
      id: phaseChanges.id,
      type: phaseChanges.type,
      effectiveDay: phaseChanges.effectiveDay,
      oldName: phaseChanges.oldName,
      newName: phaseChanges.newName,
    })
    .from(phaseChanges)
    .innerJoin(phases, eq(phases.id, phaseChanges.phaseId))
    .where(
      and(
        lte(phaseChanges.effectiveDay, today),
        or(
          isNull(phases.endDate),
          lte(phaseChanges.effectiveDay, phases.endDate),
        ),
      ),
    )
    .orderBy(
      desc(phaseChanges.effectiveDay),
      desc(phaseChanges.createdAt),
      desc(phaseChanges.id),
    );
}

/** What Overview needs before the Today card exists. */
export async function getTodayState(
  db: Db,
  today: string,
): Promise<"no-phase-yet" | "no-current-phase" | "in-phase"> {
  const rows = await db
    .select({ startDate: phases.startDate, endDate: phases.endDate })
    .from(phases);
  if (rows.length === 0) return "no-phase-yet";
  const current = rows.some(
    (p) => p.startDate <= today && (p.endDate === null || p.endDate >= today),
  );
  return current ? "in-phase" : "no-current-phase";
}
