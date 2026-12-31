/** Helpers of the tests of app phases and sessions. */
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { changeText } from "@/lib/phase-rules";
import { getChangeHistory } from "@/services/overview";
import { createPhase } from "@/services/phases";
import { listSessions } from "@/services/sessions";

export async function clearDb(db: Db) {
  await db.delete(completions);
  await db.delete(phaseChanges);
  await db.delete(sessions);
  await db.delete(phases);
}

export function addSample(
  db: Db,
  name: string,
  startDate: string,
  today: string,
  list = ["A", "B", "C"],
) {
  const colored = list.map((name, color) => ({ name, color }));
  return createPhase(db, { name, startDate, sessions: colored }, today);
}

/** Checks the session of that name that is in the list on `day`. */
export async function check(
  db: Db,
  phaseId: string,
  name: string,
  day: string,
) {
  const session = (await listSessions(db, phaseId, day)).find(
    (s) => s.name === name,
  )!;
  await db
    .insert(completions)
    .values({ sessionId: session.id, day, doneAt: `${day} 09:00:00` });
}

export async function phaseById(db: Db, id: string) {
  const [row] = await db.select().from(phases).where(eq(phases.id, id));
  return row;
}

export async function sessionNames(db: Db, phaseId: string, day: string) {
  return (await listSessions(db, phaseId, day)).map((s) => s.name);
}

export async function history(db: Db, today: string) {
  return (await getChangeHistory(db, today)).map(changeText);
}

/** Everything known about one day: the list and the checks. */
export async function snapshot(db: Db, phaseId: string, day: string) {
  const list = await listSessions(db, phaseId, day);
  const checks = await db
    .select({ sessionId: completions.sessionId, doneAt: completions.doneAt })
    .from(completions)
    .innerJoin(sessions, eq(sessions.id, completions.sessionId))
    .where(and(eq(sessions.phaseId, phaseId), eq(completions.day, day)))
    .orderBy(completions.doneAt);
  return {
    list: list.map((s) => ({ id: s.id, name: s.name, color: s.color })),
    checks,
  };
}
