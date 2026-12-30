/**
 * Sessions of an app phase (E-01 to E-07). Sessions are versioned by date (D-07):
 * a session with a past day is never renamed or deleted, only closed.
 */
import { and, asc, eq, gte, isNull, lte, max, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions, phaseChanges, sessions } from "@/db/schema";
import { addDays } from "@/lib/dates";
import type { DraftSession } from "@/lib/phase-input";
import {
  effectiveDay,
  firstUnusedColor,
  MAX_SESSIONS,
} from "@/lib/phase-rules";
import { RuleError } from "./errors";

export type SessionRow = typeof sessions.$inferSelect;

const inOrder = [
  asc(sessions.position),
  asc(sessions.createdAt),
  asc(sessions.id),
];

/** E-01: the list of one day of a phase. */
export function listSessions(
  db: Db,
  phaseId: string,
  day: string,
): Promise<SessionRow[]> {
  return db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.phaseId, phaseId),
        lte(sessions.activeFrom, day),
        or(isNull(sessions.activeTo), gte(sessions.activeTo, day)),
      ),
    )
    .orderBy(...inOrder);
}

/** The list as it will be: what the editor shows. */
export function listOpenSessions(
  db: Db,
  phaseId: string,
): Promise<SessionRow[]> {
  return db
    .select()
    .from(sessions)
    .where(and(eq(sessions.phaseId, phaseId), isNull(sessions.activeTo)))
    .orderBy(...inOrder);
}

/**
 * Sessions of the phase with a check today. A later day counts too: it exists
 * only after travelling west, and must not be cut off either.
 */
export async function checkedSessionIds(
  db: Db,
  phaseId: string,
  today: string,
): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ id: completions.sessionId })
    .from(completions)
    .innerJoin(sessions, eq(sessions.id, completions.sessionId))
    .where(and(eq(sessions.phaseId, phaseId), gte(completions.day, today)));
  return new Set(rows.map((row) => row.id));
}

type SaveSessions = {
  phase: { id: string; startDate: string };
  draft: DraftSession[];
  /** The open list the draft was made from */
  base: { id: string; name: string }[];
  today: string;
};

/**
 * Applies a draft of the editor: add, rename, replace, remove and reorder.
 * The caller runs it inside a transaction (E-07).
 */
export async function saveSessions(
  db: Db,
  { phase, draft, base, today }: SaveSessions,
): Promise<void> {
  if (draft.length < 1) throw new RuleError("Keep at least 1 session.");
  if (draft.length > MAX_SESSIONS) {
    throw new RuleError(`A phase has ${MAX_SESSIONS} sessions at most.`);
  }

  const open = await listOpenSessions(db, phase.id);
  const names = new Map(base.map((item) => [item.id, item.name]));
  if (
    names.size !== open.length ||
    open.some((row) => names.get(row.id) !== row.name)
  ) {
    throw new RuleError(
      "The sessions were changed somewhere else. Reload the page and try again.",
    );
  }

  const rows = new Map(open.map((row) => [row.id, row]));
  const kept = new Set<string>();
  for (const { id } of draft) {
    if (id === undefined) continue;
    if (!rows.has(id) || kept.has(id)) {
      throw new RuleError("Unknown session. Reload the page and try again.");
    }
    kept.add(id);
  }

  const checked = await checkedSessionIds(db, phase.id, today);
  /** When a change of this row takes effect, and the date it is logged on. */
  const timing = (row: SessionRow) => {
    const from = effectiveDay(today, phase.startDate, checked.has(row.id));
    // No past day: the row can be changed in place (E-03, E-04).
    const inPlace = row.activeFrom >= from;
    return { from, inPlace, logDay: inPlace ? row.activeFrom : from };
  };
  const close = (row: SessionRow, from: string) =>
    db
      .update(sessions)
      .set({ activeTo: addDays(from, -1) })
      .where(eq(sessions.id, row.id));
  const log = (
    type: (typeof phaseChanges.$inferInsert)["type"],
    day: string,
    oldName: string | null,
    newName: string | null,
  ) =>
    db.insert(phaseChanges).values({
      phaseId: phase.id,
      type,
      effectiveDay: day,
      oldName,
      newName,
    });

  for (const row of open) {
    if (kept.has(row.id)) continue;
    const { from, inPlace, logDay } = timing(row);
    if (inPlace) await db.delete(sessions).where(eq(sessions.id, row.id));
    else await close(row, from);
    await log("session_removed", logDay, row.name, null);
  }

  // Colours still on screen: kept sessions, and those that leave after today.
  const stillActive = await db
    .select({ color: sessions.color })
    .from(sessions)
    .where(and(eq(sessions.phaseId, phase.id), gte(sessions.activeTo, today)));
  const keptColors = open.filter((r) => kept.has(r.id)).map((r) => r.color);
  const usedColors = [...keptColors, ...stillActive.map((r) => r.color)];
  const addedColors: number[] = [];

  // A past day keeps its order: places are rewritten only after a real reorder.
  // Removing leaves a gap, adding goes after every place already used (E-05).
  const untouched = [
    ...open.filter((r) => kept.has(r.id)).map((r) => r.id),
    ...draft.filter((item) => item.id === undefined).map(() => undefined),
  ];
  const reordered = draft.some((item, i) => item.id !== untouched[i]);
  const [{ last }] = await db
    .select({ last: max(sessions.position) })
    .from(sessions)
    .where(eq(sessions.phaseId, phase.id));
  let next = (last ?? -1) + 1;

  for (const [index, item] of draft.entries()) {
    if (item.id === undefined) {
      const position = reordered ? index : next++;
      const color =
        firstUnusedColor([...usedColors, ...addedColors]) ??
        firstUnusedColor([...keptColors, ...addedColors]) ??
        0;
      addedColors.push(color);
      const activeFrom = effectiveDay(today, phase.startDate, false);
      await db.insert(sessions).values({
        phaseId: phase.id,
        name: item.name,
        color,
        position,
        activeFrom,
      });
      await log("session_added", activeFrom, null, item.name);
      continue;
    }

    const row = rows.get(item.id)!;
    const position = reordered ? index : row.position;
    if (item.name === row.name) {
      // E-06: order only, no new version and no log.
      if (row.position !== position) {
        await db
          .update(sessions)
          .set({ position })
          .where(eq(sessions.id, row.id));
      }
      continue;
    }

    const { from, inPlace, logDay } = timing(row);
    if (inPlace) {
      await db
        .update(sessions)
        .set({ name: item.name, position })
        .where(eq(sessions.id, row.id));
    } else {
      await close(row, from);
      await db.insert(sessions).values({
        phaseId: phase.id,
        name: item.name,
        color: row.color,
        position,
        activeFrom: from,
      });
    }
    const type = item.replaced ? "session_replaced" : "session_renamed";
    await log(type, logDay, row.name, item.name);
  }
}
