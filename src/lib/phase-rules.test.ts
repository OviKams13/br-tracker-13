import { describe, expect, it } from "vitest";
import {
  formatDayRange,
  formatLongDay,
  formatShortDay,
  formatWeekdayDay,
} from "./dates";
import {
  effectiveDay,
  firstUnusedColor,
  isAcceptedStartDate,
  startMessage,
} from "./phase-rules";

describe("effective day (E-02)", () => {
  it("is today, tomorrow or the start of a planned phase", () => {
    expect(effectiveDay("2026-12-31", "2026-10-12", false)).toBe("2026-12-31");
    expect(effectiveDay("2026-12-31", "2026-10-12", true)).toBe("2027-01-01");
    expect(effectiveDay("2026-12-31", "2027-01-05", false)).toBe("2027-01-05");
  });

  it("is said in words", () => {
    expect(startMessage("2026-12-30", "2026-12-30", false)).toBe(
      "Starts today",
    );
    expect(startMessage("2026-12-31", "2026-12-30", true)).toBe(
      "Starts tomorrow, because it is already checked today",
    );
    expect(startMessage("2026-12-31", "2026-12-30", false)).toBe(
      "Starts tomorrow",
    );
    expect(startMessage("2027-01-05", "2026-12-30", false)).toBe(
      "Starts Jan 5",
    );
  });
});

describe("colours and dates", () => {
  it("finds the first unused colour", () => {
    expect(firstUnusedColor([0, 1, 3])).toBe(2);
    expect(firstUnusedColor([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])).toBeNull();
  });

  it("accepts a start date from 2000 to one year ahead", () => {
    expect(isAcceptedStartDate("2000-01-01", "2026-12-30")).toBe(true);
    expect(isAcceptedStartDate("1999-12-31", "2026-12-30")).toBe(false);
    expect(isAcceptedStartDate("2028-01-01", "2026-12-30")).toBe(false);
  });

  it("writes days in English", () => {
    expect(formatLongDay("2026-10-12")).toBe("October 12, 2026");
    expect(formatShortDay("2028-02-29")).toBe("Feb 29, 2028");
    expect(formatWeekdayDay("2026-12-29")).toBe("Tuesday, December 29, 2026");
    expect(formatDayRange("2026-03-02", "2026-07-26")).toBe(
      "Mar 2 to Jul 26, 2026",
    );
    expect(formatDayRange("2025-11-03", "2026-02-01")).toBe(
      "Nov 3, 2025 to Feb 1, 2026",
    );
  });
});
