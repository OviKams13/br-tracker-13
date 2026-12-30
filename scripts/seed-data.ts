/**
 * Sample data for the `dev` branch only: 12 months, 2 app phases, a gap between
 * them, empty and full days, and one replaced session. The same `today` always
 * gives the same days.
 */
import { randomUUID } from "node:crypto";
import type { Db } from "@/db/client";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { addDays, diffDays } from "@/lib/dates";

const NAMES = [
  "Behavioral Interview",
  "System Design",
  "DBMS",
  "JavaScript Trivia",
  "Object Oriented Programming",
  "CV & Jobs / Dev Info",
  "GitHub Attendance",
];
/** The session that `DBMS` replaces during the second app phase. */
const REPLACED = "Operating Systems";
const REPLACED_POSITION = NAMES.indexOf("DBMS");

/** A small seeded random generator (mulberry32). */
function generator(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function atMinute(day: string, minute: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day} ${pad(Math.floor(minute / 60))}:${pad(minute % 60)}:00`;
}

export function buildSeed(today: string) {
  const first = {
    id: randomUUID(),
    name: "Warm-up (sample)",
    startDate: addDays(today, -364),
    endDate: addDays(today, -180),
  };
  const second = {
    id: randomUUID(),
    name: "La marche",
    startDate: addDays(today, -172),
    endDate: null,
  };
  const replacedOn = addDays(today, -45);

  const row = (
    phaseId: string,
    name: string,
    position: number,
    activeFrom: string,
    activeTo: string | null,
  ) => ({
    id: randomUUID(),
    phaseId,
    name,
    color: position,
    position,
    activeFrom,
    activeTo,
  });

  const sessionRows = [first, second].flatMap((phase) =>
    NAMES.flatMap((name, position) => {
      if (position !== REPLACED_POSITION) {
        return [row(phase.id, name, position, phase.startDate, phase.endDate)];
      }
      if (phase === first) {
        return [
          row(phase.id, REPLACED, position, phase.startDate, phase.endDate),
        ];
      }
      return [
        row(
          phase.id,
          REPLACED,
          position,
          phase.startDate,
          addDays(replacedOn, -1),
        ),
        row(phase.id, name, position, replacedOn, phase.endDate),
      ];
    }),
  );

  const completionRows: (typeof completions.$inferInsert)[] = [];
  const random = generator(13);
  // Today stays empty, so that checking a session can be tried.
  for (let day = first.startDate; day < today; day = addDays(day, 1)) {
    const list = sessionRows.filter(
      (s) => s.activeFrom <= day && (s.activeTo === null || day <= s.activeTo),
    );
    if (list.length === 0) continue;

    const index = diffDays(first.startDate, day);
    const roll = random();
    const done =
      roll < 0.15
        ? 0
        : roll < 0.35
          ? list.length
          : 1 + Math.floor(random() * (list.length - 1));
    const chosen = list
      .map((session) => ({ session, order: random() }))
      .sort((a, b) => a.order - b.order)
      .slice(0, done);
    // Between 08:00 and 23:59, in the order of the checks.
    const minutes = chosen
      .map(() => 8 * 60 + Math.floor(random() * 16 * 60))
      .sort((a, b) => a - b);

    chosen.forEach(({ session }, i) => {
      let doneAt: string | null = atMinute(day, minutes[i]);
      // Some old days have no time (D-11).
      if (index % 29 === 3) doneAt = null;
      // Some last checks were made after midnight and moved back (E-13).
      // Never yesterday: 00:10 today could still be in the future.
      else if (
        index % 31 === 5 &&
        i === chosen.length - 1 &&
        diffDays(day, today) >= 2
      ) {
        doneAt = atMinute(addDays(day, 1), 10);
      }
      completionRows.push({ sessionId: session.id, day, doneAt });
    });
  }

  const changeRows: (typeof phaseChanges.$inferInsert)[] = [
    {
      phaseId: first.id,
      type: "phase_started",
      effectiveDay: first.startDate,
      newName: first.name,
    },
    {
      phaseId: first.id,
      type: "phase_ended",
      effectiveDay: first.endDate,
      oldName: first.name,
    },
    {
      phaseId: second.id,
      type: "phase_started",
      effectiveDay: second.startDate,
      newName: second.name,
    },
    {
      phaseId: second.id,
      type: "session_replaced",
      effectiveDay: replacedOn,
      oldName: REPLACED,
      newName: NAMES[REPLACED_POSITION],
    },
  ];

  return {
    phases: [first, second],
    sessions: sessionRows,
    completions: completionRows,
    changes: changeRows,
  };
}

/** Deletes everything, then writes the sample data, in one transaction. */
export async function seedDatabase(db: Db, today: string) {
  const data = buildSeed(today);
  await db.transaction(async (tx) => {
    await tx.delete(completions);
    await tx.delete(phaseChanges);
    await tx.delete(sessions);
    await tx.delete(phases);
    await tx.insert(phases).values(data.phases);
    await tx.insert(sessions).values(data.sessions);
    await tx.insert(completions).values(data.completions);
    await tx.insert(phaseChanges).values(data.changes);
  });
  return data;
}
