import { describe, expect, it } from "vitest";
import { addDays, diffDays, weekday } from "./dates";
import {
  monthLabels,
  squareText,
  viewRange,
  weekColumns,
  WEEKS,
} from "./graph";

function columns(today: string, year: number | null = null) {
  const { from, to } = viewRange(today, year);
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push({ day });
  return weekColumns(days);
}

const drawn = (week: ({ day: string } | null)[]) =>
  week.flatMap((cell) => (cell ? [cell.day] : []));

describe("last 12 months", () => {
  it("starts on a Sunday, 52 weeks back, and ends today", () => {
    const grid = columns("2026-12-29"); // a Tuesday
    expect(grid).toHaveLength(WEEKS);
    expect(drawn(grid[0])[0]).toBe("2025-12-28");
    expect(drawn(grid.at(-1)!)).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
    ]);
    expect(grid.at(-1)!.slice(3)).toEqual([null, null, null, null]);
  });

  it("has 53 columns on every day of 2 years, leap year included", () => {
    for (let day = "2027-01-01"; day <= "2028-12-31"; day = addDays(day, 1)) {
      const { from, to } = viewRange(day, null);
      expect(weekday(from)).toBe(0);
      expect(columns(day)).toHaveLength(WEEKS);
      // At least a year of squares, all of it but the same date last year.
      expect(diffDays(from, to)).toBeGreaterThanOrEqual(364);
    }
  });

  it("names the months, without the sliver at the start", () => {
    expect(monthLabels(columns("2026-12-29")).map((m) => m.label)).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);
  });
});

describe("calendar year", () => {
  it("starts on January 1 and leaves the days before empty", () => {
    const grid = columns("2026-12-29", 2026); // January 1 is a Thursday
    expect(grid[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(drawn(grid[0])).toEqual(["2026-01-01", "2026-01-02", "2026-01-03"]);
    expect(monthLabels(grid)[0]).toEqual({ column: 0, label: "Jan" });
  });

  it("draws no day to come", () => {
    expect(viewRange("2026-06-15", 2026).to).toBe("2026-06-15");
  });

  it("is complete for a past leap year", () => {
    const days = columns("2029-01-01", 2028).flatMap(drawn);
    expect(days).toHaveLength(366);
    expect(days).toContain("2028-02-29");
    expect(days.at(-1)).toBe("2028-12-31");
  });

  it("works in the week of January 1", () => {
    const grid = columns("2027-01-01", 2027); // a Friday
    expect(grid).toHaveLength(1);
    expect(drawn(grid[0])).toEqual(["2027-01-01"]);
    expect(monthLabels(grid)).toEqual([{ column: 0, label: "Jan" }]);
  });

  it("does not put a name in the very last column", () => {
    // February 1, 2026 is a Sunday: its column is the last one.
    expect(monthLabels(columns("2026-02-01", 2026))).toEqual([
      { column: 0, label: "Jan" },
    ]);
  });
});

describe("text of a square", () => {
  const day = { day: "2026-12-28", inPhase: true, done: 5, total: 7 };

  it("says what was done, or that there was no phase", () => {
    expect(squareText(day)).toBe("5 of 7 sessions on December 28, 2026");
    expect(squareText({ ...day, done: 1, total: 1 })).toBe(
      "1 of 1 session on December 28, 2026",
    );
    expect(squareText({ ...day, inPhase: false })).toBe(
      "No phase on December 28, 2026",
    );
  });
});
