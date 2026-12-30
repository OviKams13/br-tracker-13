/** The grid of the graph: one column for each week, Sunday on top. */
import { addDays, formatLongDay, formatMonthShort, weekday } from "./dates";
import type { GraphDay } from "./stats";

/** Columns of the last 12 months, as on GitHub. */
export const WEEKS = 53;

/**
 * The days shown. No year: the last 53 weeks, today in the last column. A year:
 * from January 1 to December 31, without the days to come.
 */
export function viewRange(today: string, year: number | null) {
  if (year === null) {
    const sunday = addDays(today, -weekday(today));
    return { from: addDays(sunday, -7 * (WEEKS - 1)), to: today };
  }
  const end = `${year}-12-31`;
  return { from: `${year}-01-01`, to: end < today ? end : today };
}

/** Columns of 7 rows. `null` is a place without a square. */
export function weekColumns<T extends { day: string }>(
  days: T[],
): (T | null)[][] {
  if (days.length === 0) return [];
  const cells: (T | null)[] = [
    ...Array<null>(weekday(days[0].day)).fill(null),
    ...days,
  ];
  return Array.from({ length: Math.ceil(cells.length / 7) }, (_, column) =>
    Array.from({ length: 7 }, (_, row) => cells[column * 7 + row] ?? null),
  );
}

/** Columns a month name needs before the next one, or before the edge */
const LABEL_WIDTH = { next: 3, edge: 2 };

/** A month is named above the first column that starts in it. */
export function monthLabels(columns: ({ day: string } | null)[][]) {
  const labels: { column: number; label: string }[] = [];
  let previous = "";
  columns.forEach((week, column) => {
    const first = week.find((cell) => cell !== null);
    if (!first) return;
    const month = first.day.slice(0, 7);
    if (month !== previous) {
      labels.push({ column, label: formatMonthShort(first.day) });
    }
    previous = month;
  });
  // A first month of one or two weeks would run into the next name.
  if (labels.length > 1 && labels[1].column < LABEL_WIDTH.next) labels.shift();
  // A name in the very last column would stick out.
  const last = labels.at(-1);
  if (labels.length > 1 && columns.length - last!.column < LABEL_WIDTH.edge) {
    labels.pop();
  }
  return labels;
}

export function plural(count: number, one: string): string {
  return `${count} ${count === 1 ? one : `${one}s`}`;
}

/** The text of the tooltip and the accessible name of a square. */
export function squareText({ day, inPhase, done, total }: GraphDay): string {
  return inPhase
    ? `${done} of ${plural(total, "session")} on ${formatLongDay(day)}`
    : `No phase on ${formatLongDay(day)}`;
}
