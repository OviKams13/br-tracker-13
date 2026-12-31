/** One day opened from the graph: its detail and its correction (E-14). */
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions } from "@/db/schema";
import { formatTime, type LocalNow } from "@/lib/dates";
import type { DayEditInput } from "@/lib/day-input";
import { listOfDay, phaseOn } from "./completions";
import { RuleError } from "./errors";
import { listSessions } from "./sessions";

export type DaySession = {
  id: string;
  name: string;
  color: number;
  checked: boolean;
  /** `HH:MM`; empty if unchecked or unknown */
  time: string;
};

export type DayDetail = {
  day: string;
  /** Null = no phase that day: the list is empty and nothing can be edited */
  phaseName: string | null;
  sessions: DaySession[];
};

const timeOf = (doneAt: string | null) => (doneAt ? formatTime(doneAt) : "");

/** The list of that day (E-01) with its checks. */
export async function getDayDetail(db: Db, day: string): Promise<DayDetail> {
  const phase = await phaseOn(db, day);
  const list = phase ? await listSessions(db, phase.id, day) : [];
  const checks = await db
    .select({
      sessionId: completions.sessionId,
      doneAt: completions.doneAt,
    })
    .from(completions)
    .where(
      and(
        eq(completions.day, day),
        inArray(
          completions.sessionId,
          list.map((s) => s.id),
        ),
      ),
    );
  const done = new Map(checks.map((c) => [c.sessionId, c.doneAt]));
  return {
    day,
    phaseName: phase?.name ?? null,
    sessions: list.map(({ id, name, color }) => ({
      id,
      name,
      color,
      checked: done.has(id),
      time: timeOf(done.get(id) ?? null),
    })),
  };
}

/**
 * E-14: applies the changed rows in one transaction. A time that was not changed
 * keeps its full `done_at`, a new time is set on the day itself, an empty one is
 * saved as null. On today, a time cannot be later than now; "now" is the server
 * clock in the time zone of the device.
 */
export async function saveDay(db: Db, input: DayEditInput, now: LocalNow) {
  const { day, changes } = input;
  if (day > now.day) throw new RuleError("A day to come cannot be edited.");
  const minute = formatTime(now.dateTime);
  if (day === now.day && changes.some((c) => c.checked && c.time > minute)) {
    throw new RuleError(`A time cannot be later than now (${minute}).`);
  }

  await db.transaction(async (tx) => {
    const list = await listOfDay(tx, day);
    if (list.length === 0) throw new RuleError("No phase holds that day.");
    const listed = new Set(list.map((s) => s.id));

    for (const { sessionId, checked, time } of changes) {
      if (!listed.has(sessionId)) {
        throw new RuleError("The list of that day has changed. Try again.");
      }
      const one = and(
        eq(completions.sessionId, sessionId),
        eq(completions.day, day),
      );
      if (!checked) {
        await tx.delete(completions).where(one);
        continue;
      }
      const doneAt = time ? `${day} ${time}:00` : null;
      const [stored] = await tx
        .select({ doneAt: completions.doneAt })
        .from(completions)
        .where(one)
        .for("update");
      if (!stored) {
        await tx
          .insert(completions)
          .values({ sessionId, day, doneAt })
          .onConflictDoNothing();
      } else if (timeOf(stored.doneAt) !== time) {
        await tx.update(completions).set({ doneAt }).where(one);
      }
    }
  });
}
