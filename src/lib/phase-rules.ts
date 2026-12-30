/**
 * Rules of app phases and sessions that the server and the browser share. Pure:
 * no database and no Next.js here.
 */
import { addDays, formatMonthDay, isDay } from "@/lib/dates";

export const MAX_SESSIONS = 10;
export const MAX_NAME_LENGTH = 60;
export const COLOR_COUNT = 10;
/** The oldest start date accepted: a mistyped year must not reach the data. */
export const MIN_START_DATE = "2000-01-01";

/**
 * E-02: the day a session change takes effect. Today; tomorrow if the session is
 * already checked today; the start date in a phase that has not started.
 */
export function effectiveDay(
  today: string,
  phaseStart: string,
  checkedToday: boolean,
): string {
  if (phaseStart > today) return phaseStart;
  return checkedToday ? addDays(today, 1) : today;
}

/** The line under a changed session. */
export function startMessage(
  day: string,
  today: string,
  checkedToday: boolean,
): string {
  if (day === today) return "Starts today";
  if (day === addDays(today, 1)) {
    return checkedToday
      ? "Starts tomorrow, because it is already checked today"
      : "Starts tomorrow";
  }
  return `Starts ${formatMonthDay(day)}`;
}

/** E-05: the first colour of the palette that is not in `used`. */
export function firstUnusedColor(used: Iterable<number>): number | null {
  const taken = new Set(used);
  for (let color = 0; color < COLOR_COUNT; color += 1) {
    if (!taken.has(color)) return color;
  }
  return null;
}

/** A start date may be in the past or up to one year ahead. */
export function isAcceptedStartDate(day: string, today: string): boolean {
  return isDay(day) && day >= MIN_START_DATE && day <= addDays(today, 366);
}

export type ChangeType =
  | "phase_started"
  | "phase_ended"
  | "session_added"
  | "session_removed"
  | "session_replaced"
  | "session_renamed";

/** The text of one line of the change history (ERD §3). */
export function changeText(change: {
  type: ChangeType;
  oldName: string | null;
  newName: string | null;
}): string {
  const { type, oldName, newName } = change;
  switch (type) {
    case "phase_started":
      return `Phase ${newName} started`;
    case "phase_ended":
      return `Phase ${oldName} ended`;
    case "session_added":
      return `${newName} added`;
    case "session_removed":
      return `${oldName} removed`;
    case "session_replaced":
      return `${oldName} replaced by ${newName}`;
    case "session_renamed":
      return `${oldName} renamed to ${newName}`;
  }
}
