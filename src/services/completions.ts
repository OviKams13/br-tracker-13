/**
 * Checks of the day (E-12, E-13). "Now" is always given by the caller: the
 * server clock seen in the time zone of the device.
 */
import { and, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions, phases } from "@/db/schema";
import { addDays, isEarlyHours, type LocalNow } from "@/lib/dates";
import { RuleError } from "./errors";
import type { PhaseRow } from "./phases";
import { listSessions } from "./sessions";

export type TodaySession = {
  id: string;
  name: string;
  color: number;
  checked: boolean;
  /** `YYYY-MM-DD HH:MM:SS`; null if unchecked or unknown */
  doneAt: string | null;
  canCountForYesterday: boolean;
};

export type TodayView =
  | { state: "no-phase-yet" | "no-current-phase" }
  | { state: "in-phase"; phaseName: string; sessions: TodaySession[] };

/** The app phase that holds `day`: two phases never share one. */
export async function phaseOn(
  db: Db,
  day: string,
): Promise<PhaseRow | undefined> {
  const [row] = await db
    .select()
    .from(phases)
    .where(
      and(
        lte(phases.startDate, day),
        or(isNull(phases.endDate), gte(phases.endDate, day)),
      ),
    );
  return row;
}

/** E-01: the sessions of one day, whatever its phase. */
export async function listOfDay(db: Db, day: string) {
  const phase = await phaseOn(db, day);
  return phase ? listSessions(db, phase.id, day) : [];
}

/** E-13: the check was made today, before 04:00. */
function isEarlyCheck(doneAt: string | null, today: string): boolean {
  return doneAt !== null && doneAt.startsWith(today) && isEarlyHours(doneAt);
}

export async function getTodayView(db: Db, today: string): Promise<TodayView> {
  const phase = await phaseOn(db, today);
  if (!phase) {
    const [any] = await db.select({ id: phases.id }).from(phases).limit(1);
    return { state: any ? "no-current-phase" : "no-phase-yet" };
  }

  const list = await listSessions(db, phase.id, today);
  const yesterday = addDays(today, -1);
  const checks = await db
    .select({
      sessionId: completions.sessionId,
      day: completions.day,
      doneAt: completions.doneAt,
    })
    .from(completions)
    .where(
      and(
        inArray(
          completions.sessionId,
          list.map((s) => s.id),
        ),
        inArray(completions.day, [yesterday, today]),
      ),
    );
  const on = (day: string) =>
    new Map(checks.filter((c) => c.day === day).map((c) => [c.sessionId, c]));
  const todays = on(today);
  const yesterdays = on(yesterday);
  const listedYesterday = new Set(
    (await listOfDay(db, yesterday)).map((s) => s.id),
  );

  return {
    state: "in-phase",
    phaseName: phase.name,
    sessions: list.map(({ id, name, color }) => {
      const done = todays.get(id);
      const doneAt = done?.doneAt ?? null;
      return {
        id,
        name,
        color,
        checked: done !== undefined,
        doneAt,
        canCountForYesterday:
          isEarlyCheck(doneAt, today) &&
          listedYesterday.has(id) &&
          !yesterdays.has(id),
      };
    }),
  };
}

/** E-12: counts for today, with the local time. A second check is ignored. */
export async function checkSession(db: Db, sessionId: string, now: LocalNow) {
  const list = await listOfDay(db, now.day);
  if (!list.some((s) => s.id === sessionId)) {
    throw new RuleError("This session is not in today’s list any more.");
  }
  await db
    .insert(completions)
    .values({ sessionId, day: now.day, doneAt: now.dateTime })
    .onConflictDoNothing();
}

/** Removes the check of today. Past days are not touched here. */
export async function uncheckSession(db: Db, sessionId: string, now: LocalNow) {
  await db
    .delete(completions)
    .where(
      and(eq(completions.sessionId, sessionId), eq(completions.day, now.day)),
    );
}

/** E-13: the check of today moves to yesterday and keeps its time. */
export async function countForYesterday(
  db: Db,
  sessionId: string,
  now: LocalNow,
) {
  const yesterday = addDays(now.day, -1);
  const refused = () => new RuleError("This check cannot count for yesterday.");

  await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(completions)
      .where(
        and(
          eq(completions.sessionId, sessionId),
          inArray(completions.day, [yesterday, now.day]),
        ),
      )
      .for("update");
    const [check] = rows;
    // Only the check of today, and none yet yesterday.
    if (rows.length !== 1 || check.day !== now.day) throw refused();
    if (!isEarlyCheck(check.doneAt, now.day)) throw refused();
    const listed = await listOfDay(tx, yesterday);
    if (!listed.some((s) => s.id === sessionId)) throw refused();

    await tx
      .update(completions)
      .set({ day: yesterday })
      .where(
        and(eq(completions.sessionId, sessionId), eq(completions.day, now.day)),
      );
  });
}
