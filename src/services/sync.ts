/**
 * Saves one write of the Today list (E-12, E-13, E-16). Sending the same one
 * again changes nothing: an answer of the server can get lost on the way.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions } from "@/db/schema";
import { addDays, diffDays, type LocalNow } from "@/lib/dates";
import type { Operation, SendAnswer } from "@/lib/queue";
import {
  checkSession,
  countForYesterday,
  listOfDay,
  uncheckSession,
} from "./completions";
import { RuleError } from "./errors";

/** E-16: how old a write sent late may be. */
export const MAX_AGE_DAYS = 30;

async function checkOf(db: Db, sessionId: string, day: string) {
  const [row] = await db
    .select({ day: completions.day, doneAt: completions.doneAt })
    .from(completions)
    .where(and(eq(completions.sessionId, sessionId), eq(completions.day, day)));
  return row;
}

/** Seconds apart from the format: `12:00:00` and `12:00:00.000` are equal. */
const sameTime = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.slice(0, 19) === b.slice(0, 19);

async function apply(
  db: Db,
  { type, sessionId }: Operation,
  now: LocalNow,
): Promise<{ day: string; doneAt: string | null }> {
  const yesterday = addDays(now.day, -1);
  if (type === "uncheck") {
    await uncheckSession(db, sessionId, now);
    return { day: now.day, doneAt: null };
  }
  if (type === "check") {
    // Already saved, then moved to yesterday: do not check today again.
    const moved = await checkOf(db, sessionId, yesterday);
    if (moved && sameTime(moved.doneAt, now.dateTime)) return moved;
    await checkSession(db, sessionId, now);
  } else {
    // Already moved: the check sits on yesterday with a time of today.
    const today = await checkOf(db, sessionId, now.day);
    const moved = await checkOf(db, sessionId, yesterday);
    if (!today && moved?.doneAt?.startsWith(now.day)) return moved;
    await countForYesterday(db, sessionId, now);
  }
  const day = type === "check" ? now.day : yesterday;
  return (await checkOf(db, sessionId, day))!;
}

/** Sent at the click: the server's clock decides (D-04). */
export function saveLive(db: Db, op: Operation, now: LocalNow) {
  return apply(db, op, now);
}

/**
 * Sent later: day and time come from the device (D-16, E-16). `latestDay` is the
 * day of the server in the zone of the device, a few minutes ahead of it.
 */
export async function saveLate(db: Db, op: Operation, latestDay: string) {
  if (op.day > latestDay) {
    throw new RuleError("A day to come cannot be saved.");
  }
  if (diffDays(op.day, latestDay) > MAX_AGE_DAYS) {
    throw new RuleError(`It is more than ${MAX_AGE_DAYS} days old.`);
  }
  const list = await listOfDay(db, op.day);
  if (!list.some((s) => s.id === op.sessionId)) {
    throw new RuleError("This session is not in the list of that day.");
  }
  return apply(db, op, { day: op.day, dateTime: op.doneAt ?? op.day });
}

export async function answer(
  work: () => Promise<{ day: string; doneAt: string | null }>,
): Promise<SendAnswer> {
  try {
    const { day, doneAt } = await work();
    return { saved: { day, doneAt } };
  } catch (error) {
    if (error instanceof RuleError) return { refused: error.message };
    throw error;
  }
}
