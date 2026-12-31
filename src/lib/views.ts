/**
 * What the Overview and Phases screens show, computed from the rows and "today".
 * Pure: the server uses it online, the browser uses it offline.
 */
import type { AppData, PhaseData, SessionData } from "./app-data";
import { addDays, diffDays, formatTime, isEarlyHours } from "./dates";
import { viewRange } from "./graph";
import { groupBy } from "./group";
import { ACTIVITY_PAGE } from "./overview-url";
import {
  daysBetween,
  type GraphDay,
  graphYears,
  type Past,
  pastFigures,
} from "./stats";

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The order of the list: place, then age. */
const inOrder = (a: SessionData, b: SessionData) =>
  a.position - b.position ||
  compare(a.createdAt, b.createdAt) ||
  compare(a.id, b.id);

/** The app phase that holds `day`: two phases never share one. */
export function phaseOn(data: AppData, day: string): PhaseData | undefined {
  return data.phases.find(
    (p) => p.startDate <= day && (p.endDate === null || day <= p.endDate),
  );
}

/** E-01: the list of one day of a phase. */
export function sessionsOn(data: AppData, phaseId: string, day: string) {
  return data.sessions
    .filter(
      (s) =>
        s.phaseId === phaseId &&
        s.activeFrom <= day &&
        (s.activeTo === null || day <= s.activeTo),
    )
    .sort(inOrder);
}

export function listOn(data: AppData, day: string): SessionData[] {
  const phase = phaseOn(data, day);
  return phase ? sessionsOn(data, phase.id, day) : [];
}

const checksOn = (data: AppData, day: string) =>
  new Map(
    data.checks.filter((c) => c.day === day).map((c) => [c.sessionId, c]),
  );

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

/** E-13: the check was made today, before 04:00. */
export function isEarlyCheck(doneAt: string | null, today: string): boolean {
  return doneAt !== null && doneAt.startsWith(today) && isEarlyHours(doneAt);
}

export function todayView(data: AppData, today: string): TodayView {
  const phase = phaseOn(data, today);
  if (!phase) {
    return {
      state: data.phases.length ? "no-current-phase" : "no-phase-yet",
    };
  }
  const yesterday = addDays(today, -1);
  const todays = checksOn(data, today);
  const yesterdays = checksOn(data, yesterday);
  const listedYesterday = new Set(listOn(data, yesterday).map((s) => s.id));

  return {
    state: "in-phase",
    phaseName: phase.name,
    sessions: sessionsOn(data, phase.id, today).map(({ id, name, color }) => {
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

/** The list of that day (E-01) with its checks. */
export function dayDetail(data: AppData, day: string): DayDetail {
  const done = checksOn(data, day);
  return {
    day,
    phaseName: phaseOn(data, day)?.name ?? null,
    sessions: listOn(data, day).map(({ id, name, color }) => {
      const doneAt = done.get(id)?.doneAt;
      return {
        id,
        name,
        color,
        checked: done.has(id),
        time: doneAt ? formatTime(doneAt) : "",
      };
    }),
  };
}

export type Change = {
  id: string;
  type: AppData["changes"][number]["type"];
  effectiveDay: string;
  oldName: string | null;
  newName: string | null;
};

/**
 * The change history, newest first. A change planned for later shows on its day,
 * and never if the phase ends before it.
 */
export function changeHistory(data: AppData, today: string): Change[] {
  const ends = new Map(data.phases.map((p) => [p.id, p.endDate]));
  return data.changes
    .filter((c) => {
      const end = ends.get(c.phaseId);
      return (
        end !== undefined &&
        c.effectiveDay <= today &&
        (end === null || c.effectiveDay <= end)
      );
    })
    .sort(
      (a, b) =>
        compare(b.effectiveDay, a.effectiveDay) ||
        compare(b.createdAt, a.createdAt) ||
        compare(b.id, a.id),
    )
    .map(({ id, type, effectiveDay, oldName, newName }) => ({
      id,
      type,
      effectiveDay,
      oldName,
      newName,
    }));
}

export type ActivityCheck = {
  id: string;
  name: string;
  color: number;
  doneAt: string | null;
};

export type ActivityDay = {
  day: string;
  changes: Change[];
  /** Null = no session checked that day */
  phaseName: string | null;
  /** Latest first, the ones without a time last */
  checks: ActivityCheck[];
};

export type Activity = { days: ActivityDay[]; hasMore: boolean };

/** Latest first; a session without a time comes after all the others. */
function latestFirst(a: ActivityCheck, b: ActivityCheck): number {
  if (a.doneAt === b.doneAt) return 0;
  if (a.doneAt === null) return 1;
  if (b.doneAt === null) return -1;
  return a.doneAt < b.doneAt ? 1 : -1;
}

/** The newest `pages` × 10 days with a check or a phase change, up to today. */
export function activity(data: AppData, today: string, pages = 1): Activity {
  const wanted = pages * ACTIVITY_PAGE;
  const changes = changeHistory(data, today);
  const byDay = groupBy(
    data.checks.filter((c) => c.day <= today),
    (c) => c.day,
  );
  const all = [
    ...new Set([...byDay.keys(), ...changes.map((c) => c.effectiveDay)]),
  ]
    .sort()
    .reverse();

  const sessions = new Map(data.sessions.map((s) => [s.id, s]));
  const phases = new Map(data.phases.map((p) => [p.id, p.name]));
  return {
    hasMore: all.length > wanted,
    days: all.slice(0, wanted).map((day) => {
      const done = (byDay.get(day) ?? [])
        .map((check) => ({ check, session: sessions.get(check.sessionId)! }))
        // The order of the list, for sessions with the same time or none.
        .sort((a, b) => inOrder(a.session, b.session));
      return {
        day,
        changes: changes.filter((c) => c.effectiveDay === day),
        phaseName: done[0] ? phases.get(done[0].session.phaseId)! : null,
        checks: done
          .map(({ check, session }) => ({
            id: check.id,
            name: session.name,
            color: session.color,
            doneAt: check.doneAt,
          }))
          .sort(latestFirst),
      };
    }),
  };
}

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

/** `requested` comes from the address: anything but a listed year is ignored. */
export function graphView(
  data: AppData,
  today: string,
  requested?: unknown,
): GraphView {
  const years = graphYears(data.phases, today);
  const year = years.find((y) => String(y) === requested) ?? null;
  const { from, to } = viewRange(today, year);
  return {
    today,
    year,
    years,
    days: daysBetween(data, from, to),
    todayDay: daysBetween(data, today, today)[0],
    past: pastFigures(data, today),
  };
}

export type PhaseSummary = PhaseData & {
  /** Sessions checked in the whole phase */
  completed: number;
  /** The list of the day that fits: today, its first day or its last day */
  list: SessionData[];
};

export type ActivePhase = PhaseSummary & {
  /** 1 on the first day; 0 for a planned phase */
  dayNumber: number;
  /** What the editor starts from, with the check of today (E-02) */
  open: (SessionData & { checkedToday: boolean })[];
};

export type PhasesView = {
  current: ActivePhase | null;
  planned: ActivePhase | null;
  past: PhaseSummary[];
};

export function phasesView(data: AppData, today: string): PhasesView {
  const sessions = new Map(data.sessions.map((s) => [s.id, s]));
  const completed = new Map<string, number>();
  // A later day counts as today: it exists only after travelling west.
  const checkedToday = new Set<string>();
  for (const check of data.checks) {
    const phaseId = sessions.get(check.sessionId)!.phaseId;
    completed.set(phaseId, (completed.get(phaseId) ?? 0) + 1);
    if (check.day >= today) checkedToday.add(check.sessionId);
  }

  const view: PhasesView = { current: null, planned: null, past: [] };
  const newestFirst = [...data.phases].sort((a, b) =>
    compare(b.startDate, a.startDate),
  );
  for (const phase of newestFirst) {
    const summary = (day: string): PhaseSummary => ({
      ...phase,
      completed: completed.get(phase.id) ?? 0,
      list: sessionsOn(data, phase.id, day),
    });

    if (phase.endDate !== null && phase.endDate < today) {
      view.past.push(summary(phase.endDate));
      continue;
    }
    const planned = phase.startDate > today;
    view[planned ? "planned" : "current"] = {
      ...summary(planned ? phase.startDate : today),
      dayNumber: planned ? 0 : diffDays(phase.startDate, today) + 1,
      open: data.sessions
        .filter((s) => s.phaseId === phase.id && s.activeTo === null)
        .sort(inOrder)
        .map((row) => ({ ...row, checkedToday: checkedToday.has(row.id) })),
    };
  }
  return view;
}
