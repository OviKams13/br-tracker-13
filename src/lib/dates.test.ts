import { describe, expect, it } from "vitest";
import {
  addDays,
  diffDays,
  formatTime,
  isDay,
  isEarlyHours,
  localNow,
  resolveTimeZone,
  secondsUntilNextDay,
  weekday,
  parseTime,
} from "./dates";

// UTC+2, no daylight saving time
const ZONE = "Africa/Lubumbashi";

describe("localNow: server in UTC, device in UTC+2", () => {
  it.each([
    ["2026-12-29T21:59:00Z", "2026-12-29", "2026-12-29 23:59:00", false],
    ["2026-12-29T22:00:00Z", "2026-12-30", "2026-12-30 00:00:00", true],
    ["2026-12-30T01:59:00Z", "2026-12-30", "2026-12-30 03:59:00", true],
    ["2026-12-30T02:00:00Z", "2026-12-30", "2026-12-30 04:00:00", false],
  ])("%s", (instant, day, dateTime, early) => {
    const now = localNow(ZONE, new Date(instant));
    expect(now).toEqual({ day, dateTime });
    expect(isEarlyHours(now.dateTime)).toBe(early);
  });

  it("goes from December 31 to January 1", () => {
    expect(localNow(ZONE, new Date("2026-12-31T21:59:59Z")).day).toBe(
      "2026-12-31",
    );
    expect(localNow(ZONE, new Date("2026-12-31T22:00:00Z")).day).toBe(
      "2027-01-01",
    );
  });

  it("can be a day behind the server", () => {
    const now = localNow("America/New_York", new Date("2026-12-30T01:00:00Z"));
    expect(now.day).toBe("2026-12-29");
  });
});

describe("day arithmetic", () => {
  it("crosses the end of a year", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("knows February 29", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(diffDays("2028-01-01", "2029-01-01")).toBe(366);
  });

  it("counts backwards", () => {
    expect(diffDays("2026-12-29", "2026-12-28")).toBe(-1);
  });

  it("gives Sunday as 0", () => {
    expect(weekday("2026-12-27")).toBe(0);
    expect(weekday("2026-12-29")).toBe(2);
  });
});

describe("validation", () => {
  it("accepts only real days", () => {
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2027-02-29")).toBe(false);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("2026-1-1")).toBe(false);
    expect(() => addDays("2027-02-29", 1)).toThrow(RangeError);
  });

  it("falls back to the default time zone", () => {
    expect(resolveTimeZone("Europe/Paris")).toBe("Europe/Paris");
    expect(resolveTimeZone("Not/AZone")).toBe(ZONE);
    expect(resolveTimeZone("")).toBe(ZONE);
    expect(resolveTimeZone(undefined)).toBe(ZONE);
  });
});

describe("the time of a check and the end of the day", () => {
  it("shows a 24-hour time without seconds", () => {
    expect(formatTime("2026-12-29 00:05:59")).toBe("00:05");
    expect(formatTime("2026-12-29 23:59:00")).toBe("23:59");
  });

  it.each([
    ["00:00:00", 86_400],
    ["03:59:00", 72_060],
    ["23:59:59", 1],
  ])("counts the seconds from %s to midnight", (time, seconds) => {
    expect(secondsUntilNextDay(`2026-12-29 ${time}`)).toBe(seconds);
  });
});

describe("parseTime", () => {
  it.each([
    ["", ""],
    ["  ", ""],
    ["07:05", "07:05"],
    ["7:05", "07:05"],
    ["0705", "07:05"],
    ["2359", "23:59"],
  ])("reads %j as %j", (typed, time) => {
    expect(parseTime(typed)).toBe(time);
  });

  it.each(["24:00", "12:60", "7", "7:5", "07:05 PM", "abc"])(
    "refuses %j",
    (typed) => {
      expect(parseTime(typed)).toBeNull();
    },
  );
});
