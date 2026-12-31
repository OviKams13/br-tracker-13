/**
 * App phases (E-08 to E-11). Every write runs in one transaction, with its line
 * in the change history. "Today" is always given by the caller.
 */
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  lt,
  ne,
  or,
  isNull,
  sql,
} from "drizzle-orm";
import type { Db } from "@/db/client";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { addDays, formatShortDay } from "@/lib/dates";
import type { NewPhaseInput, PhaseEditInput } from "@/lib/phase-input";
import { isAcceptedStartDate, MAX_SESSIONS } from "@/lib/phase-rules";
import { GREY } from "@/lib/session-colors";
import { RuleError } from "./errors";
import { saveSessions } from "./sessions";

export type PhaseRow = typeof phases.$inferSelect;

/** The latest phase by start date, planned or not. */
export async function latestPhase(db: Db): Promise<PhaseRow | undefined> {
  const [row] = await db
    .select()
    .from(phases)
    .orderBy(desc(phases.startDate))
    .limit(1);
  return row;
}

/** Reads a phase and locks it until the end of the transaction. */
async function lockPhase(db: Db, id: string): Promise<PhaseRow> {
  const [row] = await db
    .select()
    .from(phases)
    .where(eq(phases.id, id))
    .for("update");
  if (!row) throw new RuleError("This phase does not exist any more.");
  return row;
}

/** A phase that still has a future: its sessions can be edited. */
export function isEditable(
  phase: { endDate: string | null },
  today: string,
): boolean {
  return phase.endDate === null || phase.endDate > today;
}

/** Sets or removes the last day of a phase, with its line in the history. */
async function setPhaseEnd(db: Db, phase: PhaseRow, endDate: string | null) {
  await db.update(phases).set({ endDate }).where(eq(phases.id, phase.id));
  await db
    .delete(phaseChanges)
    .where(
      and(
        eq(phaseChanges.phaseId, phase.id),
        eq(phaseChanges.type, "phase_ended"),
      ),
    );
  if (endDate === null) return;
  await db.insert(phaseChanges).values({
    phaseId: phase.id,
    type: "phase_ended",
    effectiveDay: endDate,
    oldName: phase.name,
  });
}

function requireStartDate(day: string, today: string) {
  if (!isAcceptedStartDate(day, today)) {
    throw new RuleError(
      "The start date must be between 2000 and one year from today.",
    );
  }
}

/**
 * E-08: creates a phase, today, in the past or planned for later, and closes the
 * previous one the day before.
 */
export async function createPhase(
  db: Db,
  input: NewPhaseInput,
  today: string,
): Promise<string> {
  const { name, startDate } = input;
  requireStartDate(startDate, today);
  if (input.sessions.length < 1) {
    throw new RuleError("Keep at least 1 session.");
  }
  if (input.sessions.length > MAX_SESSIONS) {
    throw new RuleError(`A phase has ${MAX_SESSIONS} sessions at most.`);
  }

  return db.transaction(async (tx) => {
    const previous = await latestPhase(tx);
    // Grey is never chosen: it only follows a session reused from before.
    if (input.sessions.some((s) => s.color === GREY)) {
      const [grey] = previous
        ? await tx
            .select({ id: sessions.id })
            .from(sessions)
            .where(
              and(eq(sessions.phaseId, previous.id), eq(sessions.color, GREY)),
            )
            .limit(1)
        : [];
      if (!grey) throw new RuleError("Choose one of the 9 colours.");
    }
    if (previous) {
      // E-10
      if (previous.startDate > today) {
        throw new RuleError(
          `${previous.name} is already planned. Cancel it first.`,
        );
      }
      if (startDate <= previous.startDate) {
        throw new RuleError(
          `The start date must be after ${formatShortDay(previous.startDate)}, when ${previous.name} started.`,
        );
      }
      const [checked] = await tx
        .select({ id: completions.id })
        .from(completions)
        .innerJoin(sessions, eq(sessions.id, completions.sessionId))
        .where(
          and(
            eq(sessions.phaseId, previous.id),
            gte(completions.day, startDate),
          ),
        )
        .limit(1);
      if (checked) {
        throw new RuleError(
          `${previous.name} has checked sessions on or after that day. Choose a later date.`,
        );
      }
      if (previous.endDate === null || previous.endDate >= startDate) {
        await setPhaseEnd(tx, previous, addDays(startDate, -1));
      }
    }

    const [phase] = await tx
      .insert(phases)
      .values({ name, startDate })
      .returning({ id: phases.id });
    await tx.insert(sessions).values(
      input.sessions.map((session, position) => ({
        phaseId: phase.id,
        name: session.name,
        color: session.color,
        position,
        activeFrom: startDate,
      })),
    );
    await tx.insert(phaseChanges).values({
      phaseId: phase.id,
      type: "phase_started",
      effectiveDay: startDate,
      newName: name,
    });
    return phase.id;
  });
}

/** E-09: today is the last day. */
export async function endPhase(db: Db, id: string, today: string) {
  await db.transaction(async (tx) => {
    const phase = await lockPhase(tx, id);
    if (phase.startDate > today || !isEditable(phase, today)) {
      throw new RuleError("This phase cannot be ended.");
    }
    await setPhaseEnd(tx, phase, today);
  });
}

/**
 * E-10: deletes a phase that has not started, and reopens the previous one if
 * creating it had closed it.
 */
export async function cancelPlannedPhase(db: Db, id: string, today: string) {
  await db.transaction(async (tx) => {
    const phase = await lockPhase(tx, id);
    if (phase.startDate <= today) {
      throw new RuleError(
        "Only a phase that has not started can be cancelled.",
      );
    }

    // The closing line written by `createPhase` has the time of its transaction,
    // the same as `created_at` of the planned phase. A phase ended by hand, even
    // afterwards, has another time and stays ended.
    const closedByIt = await tx
      .select({ id: phaseChanges.phaseId })
      .from(phaseChanges)
      .where(
        and(
          eq(phaseChanges.type, "phase_ended"),
          ne(phaseChanges.phaseId, id),
          eq(
            phaseChanges.createdAt,
            sql`(SELECT ${phases.createdAt} FROM ${phases} WHERE ${phases.id} = ${id})`,
          ),
        ),
      );

    await tx.delete(phaseChanges).where(eq(phaseChanges.phaseId, id));
    await tx.delete(sessions).where(eq(sessions.phaseId, id));
    await tx.delete(phases).where(eq(phases.id, id));

    if (closedByIt.length === 0) return;
    const reopened = await tx
      .select()
      .from(phases)
      .where(
        inArray(
          phases.id,
          closedByIt.map((row) => row.id),
        ),
      );
    for (const previous of reopened) await setPhaseEnd(tx, previous, null);
  });
}

/** A new name applies everywhere, history included: only sessions are versioned. */
export async function renamePhase(db: Db, id: string, name: string) {
  await db.transaction(async (tx) => {
    const phase = await lockPhase(tx, id);
    if (phase.name === name) return;
    await tx.update(phases).set({ name }).where(eq(phases.id, id));
    await tx
      .update(phaseChanges)
      .set({ newName: name })
      .where(
        and(
          eq(phaseChanges.phaseId, id),
          eq(phaseChanges.type, "phase_started"),
        ),
      );
    await tx
      .update(phaseChanges)
      .set({ oldName: name })
      .where(
        and(eq(phaseChanges.phaseId, id), eq(phaseChanges.type, "phase_ended")),
      );
  });
}

/** E-11: the start date can move earlier, never later, without overlap. */
export async function moveStartDate(
  db: Db,
  id: string,
  startDate: string,
  today: string,
) {
  await db.transaction(async (tx) => {
    const phase = await lockPhase(tx, id);
    if (startDate === phase.startDate) return;
    if (startDate > phase.startDate) {
      throw new RuleError("The start date can only move earlier.");
    }
    requireStartDate(startDate, today);

    const [overlapped] = await tx
      .select({ name: phases.name })
      .from(phases)
      .where(
        and(
          ne(phases.id, id),
          lt(phases.startDate, phase.startDate),
          or(isNull(phases.endDate), gte(phases.endDate, startDate)),
        ),
      )
      .limit(1);
    if (overlapped) {
      throw new RuleError(
        `That date overlaps ${overlapped.name}. Two phases cannot share a day.`,
      );
    }

    await tx.update(phases).set({ startDate }).where(eq(phases.id, id));
    // Sessions that started with the phase move with it, and their history.
    await tx
      .update(sessions)
      .set({ activeFrom: startDate })
      .where(
        and(eq(sessions.phaseId, id), eq(sessions.activeFrom, phase.startDate)),
      );
    await tx
      .update(phaseChanges)
      .set({ effectiveDay: startDate })
      .where(
        and(
          eq(phaseChanges.phaseId, id),
          eq(phaseChanges.effectiveDay, phase.startDate),
          ne(phaseChanges.type, "phase_ended"),
        ),
      );
  });
}

/** "Save changes": name, start date and sessions together (E-07). */
export async function savePhaseEdit(
  db: Db,
  input: PhaseEditInput,
  today: string,
) {
  await db.transaction(async (tx) => {
    const phase = await lockPhase(tx, input.phaseId);
    if (!isEditable(phase, today)) {
      throw new RuleError("This phase has ended and cannot be edited.");
    }
    await renamePhase(tx, phase.id, input.name);
    await moveStartDate(tx, phase.id, input.startDate, today);
    await saveSessions(tx, {
      phase: { id: phase.id, startDate: input.startDate },
      draft: input.sessions,
      base: input.base,
      today,
    });
  });
}
