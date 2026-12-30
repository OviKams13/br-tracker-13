import { describe, expect, it } from "vitest";
import {
  daysBetween,
  graphYears,
  type History,
  pastFigures,
  streakLine,
  totalSessions,
} from "./stats";

const TODAY = "2026-12-29";
const none = { done: 0, total: 2 };

/** One open phase with sessions "a" and "b"; "b" leaves on December 20. */
function history(...checks: [string, string][]): History {
  return {
    phases: [{ id: "p", startDate: "2026-12-01", endDate: null }],
    sessions: [
      { id: "a", phaseId: "p", activeFrom: "2026-12-01", activeTo: null },
      {
        id: "b",
        phaseId: "p",
        activeFrom: "2026-12-01",
        activeTo: "2026-12-20",
      },
    ],
    checks: checks.map(([sessionId, day]) => ({ sessionId, day })),
  };
}

const line = (rows: History, today = none) =>
  streakLine(pastFigures(rows, TODAY), today);

describe("days between two dates", () => {
  it("includes both ends and counts the sessions of each day", () => {
    const rows = history(["a", "2026-12-20"], ["b", "2026-12-20"]);
    expect(daysBetween(rows, "2026-12-20", "2026-12-21")).toEqual([
      { day: "2026-12-20", inPhase: true, done: 2, total: 2 },
      { day: "2026-12-21", inPhase: true, done: 0, total: 1 },
    ]);
  });

  it("marks the days outside a phase", () => {
    expect(daysBetween(history(), "2026-11-30", "2026-11-30")).toEqual([
      { day: "2026-11-30", inPhase: false, done: 0, total: 0 },
    ]);
  });

  it("goes over February 29", () => {
    const days = daysBetween(history(), "2028-02-28", "2028-03-01");
    expect(days.map((d) => d.day)).toEqual([
      "2028-02-28",
      "2028-02-29",
      "2028-03-01",
    ]);
  });

  it("adds up the sessions", () => {
    const rows = history(["a", "2026-12-02"], ["b", "2026-12-02"]);
    expect(totalSessions(daysBetween(rows, "2026-12-01", TODAY))).toBe(2);
  });
});

describe("years", () => {
  it("goes from the year of the first phase to the current one", () => {
    const phases = [{ id: "p", startDate: "2025-03-01", endDate: null }];
    expect(graphYears(phases, "2027-01-01")).toEqual([2027, 2026, 2025]);
  });

  it("is the current year without a phase, or with one planned later", () => {
    expect(graphYears([], TODAY)).toEqual([2026]);
    const planned = [{ id: "p", startDate: "2027-01-02", endDate: null }];
    expect(graphYears(planned, TODAY)).toEqual([2026]);
  });
});

describe("streaks and full days", () => {
  it("is zero with an empty database", () => {
    const empty = { phases: [], sessions: [], checks: [] };
    expect(line(empty, { done: 0, total: 0 })).toEqual({
      current: 0,
      longest: 0,
      fullDays: 0,
    });
  });

  it("is not broken by a today without a check yet", () => {
    const rows = history(["a", "2026-12-27"], ["a", "2026-12-28"]);
    expect(line(rows)).toMatchObject({ current: 2, longest: 2 });
    expect(line(rows, { done: 1, total: 2 })).toMatchObject({
      current: 3,
      longest: 3,
    });
  });

  it("is broken by a hole of one day", () => {
    const rows = history(
      ["a", "2026-12-23"],
      ["a", "2026-12-24"],
      ["a", "2026-12-25"],
      ["a", "2026-12-27"],
    );
    expect(line(rows)).toMatchObject({ current: 0, longest: 3 });
  });

  it("counts one single day", () => {
    expect(line(history(["a", "2026-12-28"]))).toMatchObject({
      current: 1,
      longest: 1,
    });
    expect(line(history(), { done: 1, total: 2 })).toMatchObject({
      current: 1,
      longest: 1,
    });
  });

  it("counts a day as full against its own list", () => {
    const rows = history(
      ["a", "2026-12-20"], // 1 of 2
      ["a", "2026-12-21"], // 1 of 1
    );
    expect(line(rows).fullDays).toBe(1);
    expect(line(rows, { done: 1, total: 1 }).fullDays).toBe(2);
  });
});
