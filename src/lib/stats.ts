/**
 * The figures of the graph (F7, F8), from rows already read. No database here:
 * the SQL of ERD §4 is the reference the tests compare these results with.
 */
import { addDays } from "./dates";
import { groupBy } from "./group";

export type History = {
  phases: { id: string; startDate: string; endDate: string | null }[];
  sessions: {
    id: string;
    phaseId: string;
    activeFrom: string;
    activeTo: string | null;
  }[];
  checks: { sessionId: string; day: string }[];
};

export type GraphDay = {
  day: string;
  /** False before the first app phase and in a gap */
  inPhase: boolean;
  done: number;
  total: number;
};

/** One entry for each day from `from` to `to`, both included (E-01). */
export function daysBetween(
  { phases, sessions, checks }: History,
  from: string,
  to: string,
): GraphDay[] {
  const checked = new Set(checks.map((c) => `${c.sessionId} ${c.day}`));
  const byPhase = groupBy(sessions, (s) => s.phaseId);

  const days: GraphDay[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const phase = phases.find(
      (p) => p.startDate <= day && (p.endDate === null || day <= p.endDate),
    );
    const list = phase
      ? (byPhase.get(phase.id) ?? []).filter(
          (s) =>
            s.activeFrom <= day && (s.activeTo === null || day <= s.activeTo),
        )
      : [];
    days.push({
      day,
      inPhase: phase !== undefined,
      done: list.filter((s) => checked.has(`${s.id} ${day}`)).length,
      total: list.length,
    });
  }
  return days;
}

export function totalSessions(days: GraphDay[]): number {
  return days.reduce((sum, d) => sum + d.done, 0);
}

export function isFullDay({ done, total }: { done: number; total: number }) {
  return total > 0 && done === total;
}

/** The years of the year buttons, newest first. */
export function graphYears(phases: History["phases"], today: string): number[] {
  const current = Number(today.slice(0, 4));
  const first = Math.min(
    current,
    ...phases.map((p) => Number(p.startDate.slice(0, 4))),
  );
  return Array.from({ length: current - first + 1 }, (_, i) => current - i);
}

/** The figures of every day before today: today can still change. */
export type Past = {
  /** Length of the run of days that ends yesterday */
  run: number;
  longest: number;
  fullDays: number;
};

export function pastFigures(history: History, today: string): Past {
  const active = [...new Set(history.checks.map((c) => c.day))]
    .filter((day) => day < today)
    .sort();
  let run = 0;
  let longest = 0;
  let previous = "";
  for (const day of active) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  if (previous !== addDays(today, -1)) run = 0;

  const starts = history.phases.map((p) => p.startDate).sort();
  const fullDays = starts.length
    ? daysBetween(history, starts[0], addDays(today, -1)).filter(isFullDay)
        .length
    : 0;
  return { run, longest, fullDays };
}

/**
 * The streak line, once today is known (D-10): today adds to the streak with one
 * session, and does not break it without.
 */
export function streakLine(
  past: Past,
  today: { done: number; total: number },
): { current: number; longest: number; fullDays: number } {
  const current = past.run + (today.done > 0 ? 1 : 0);
  return {
    current,
    longest: Math.max(past.longest, current),
    fullDays: past.fullDays + (isFullDay(today) ? 1 : 0),
  };
}
