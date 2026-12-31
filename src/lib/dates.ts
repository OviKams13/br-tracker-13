/**
 * The only file allowed to do date and time-zone work (Execution Context §3).
 *
 * A day is always a string `YYYY-MM-DD`. A local date and time is a string
 * `YYYY-MM-DD HH:MM:SS`, the format of a `timestamp` column without time zone.
 * Day arithmetic goes through UTC only, so the time zone of the machine
 * running the code never changes a result.
 */

export const DEFAULT_TIME_ZONE = "Africa/Lubumbashi";

/** Before this hour, a check can still be moved to the day before (D-05). */
const EARLY_HOURS_END = 4;

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export type LocalNow = {
  /** `YYYY-MM-DD` */
  day: string;
  /** `YYYY-MM-DD HH:MM:SS` */
  dateTime: string;
};

function toUtcMs(day: string): number | null {
  const match = DAY_PATTERN.exec(day);
  if (!match) return null;
  const [year, month, date] = match.slice(1).map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  // Date.UTC rolls February 30 over to March: refuse what does not round-trip.
  return utc.toISOString().slice(0, 10) === day ? utc.getTime() : null;
}

function requireUtcMs(day: string): number {
  const ms = toUtcMs(day);
  if (ms === null) throw new RangeError(`Invalid day: ${day}`);
  return ms;
}

export function isDay(value: string): boolean {
  return toUtcMs(value) !== null;
}

export function addDays(day: string, count: number): string {
  return new Date(requireUtcMs(day) + count * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** Number of days from `from` to `to`, negative if `to` is earlier. */
export function diffDays(from: string, to: string): number {
  return (requireUtcMs(to) - requireUtcMs(from)) / DAY_MS;
}

/** 0 = Sunday, the first row of the graph. */
export function weekday(day: string): number {
  return new Date(requireUtcMs(day)).getUTCDay();
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Checks the value sent by the device; falls back to the default zone. */
export function resolveTimeZone(value: string | null | undefined): string {
  return value && isTimeZone(value) ? value : DEFAULT_TIME_ZONE;
}

/** The server clock (`now`) seen in the time zone of the device (D-04). */
export function localNow(timeZone: string, now: Date = new Date()): LocalNow {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)!.value;

  const day = `${part("year")}-${part("month")}-${part("day")}`;
  return {
    day,
    dateTime: `${day} ${part("hour")}:${part("minute")}:${part("second")}`,
  };
}

/** True from 00:00 to 03:59. */
export function isEarlyHours(dateTime: string): boolean {
  return Number(dateTime.slice(11, 13)) < EARLY_HOURS_END;
}

/** The cookie that carries the time zone of the device. */
export const TIME_ZONE_COOKIE = "br_tz";

function formatter(options: Intl.DateTimeFormatOptions) {
  // A day has no time zone: UTC in, UTC out.
  const format = new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  });
  return (day: string) => format.format(requireUtcMs(day));
}

/** "October 12, 2026" */
export const formatLongDay = formatter({
  month: "long",
  day: "numeric",
  year: "numeric",
});

/** "Tuesday, December 29, 2026" */
export const formatWeekdayDay = formatter({
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

/** "Dec 14, 2026" */
export const formatShortDay = formatter({
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "Dec 30" */
export const formatMonthDay = formatter({ month: "short", day: "numeric" });

/** "Mar 2 to Jul 26, 2026"; both years when they differ. */
export function formatDayRange(from: string, to: string): string {
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const start = sameYear ? formatMonthDay(from) : formatShortDay(from);
  return `${start} to ${formatShortDay(to)}`;
}

/**
 * When a backup was made: the exact instant for the file, and the clock of the
 * PC (`2026-12-31_14-05-09`) for its name.
 */
export function backupStamp(now: Date) {
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
  return {
    createdAt: now.toISOString(),
    fileName: localNow(timeZone, now)
      .dateTime.replace(" ", "_")
      .replaceAll(":", "-"),
  };
}

/** "07:02" of a local date and time. */
export function formatTime(dateTime: string): string {
  return dateTime.slice(11, 16);
}

/** From a local date and time to the next midnight, on a day of 24 hours. */
export function secondsUntilNextDay(dateTime: string): number {
  const [hours, minutes, seconds] = dateTime.slice(11).split(":").map(Number);
  return DAY_MS / 1000 - (hours * 3600 + minutes * 60 + seconds);
}

/** "Dec", the month labels of the graph */
export const formatMonthShort = formatter({ month: "short" });

/**
 * A typed time as `HH:MM`, 24 hours (C-03). Empty stays empty, anything else is
 * null. The colon may be left out: the number pad of a phone has none.
 */
export function parseTime(text: string): string | null {
  const value = text.trim();
  if (value === "") return "";
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value);
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}
