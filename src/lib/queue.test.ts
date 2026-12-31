import { describe, expect, it } from "vitest";
import type { AppData } from "./app-data";
import { type Applied, applyOperations, operationSchema } from "./queue";

const DAY = "2026-12-30";
const data: AppData = { phases: [], sessions: [], checks: [], changes: [] };

const op = (type: Applied["type"], id: string, time = "09:00:00"): Applied => ({
  id,
  type,
  sessionId: "s",
  day: DAY,
  doneAt: `${DAY} ${time}`,
});
const days = (ops: Applied[]) =>
  applyOperations(data, ops).checks.map((c) => [c.day, c.doneAt]);

describe("writes applied on the device", () => {
  it("follows the order of the clicks", () => {
    expect(days([op("check", "1"), op("uncheck", "2")])).toEqual([]);
    expect(
      days([
        op("check", "1"),
        op("uncheck", "2"),
        op("check", "3", "10:00:00"),
      ]),
    ).toEqual([[DAY, `${DAY} 10:00:00`]]);
  });

  it("changes nothing when the same write is applied twice", () => {
    const early = op("check", "1", "00:10:00");
    expect(days([early, early])).toHaveLength(1);
    const moved = op("yesterday", "2", "00:10:00");
    expect(days([early, moved, moved])).toEqual([
      ["2026-12-29", `${DAY} 00:10:00`],
    ]);
  });

  it("refuses a check without the time of its day", () => {
    const valid = {
      id: crypto.randomUUID(),
      type: "check",
      sessionId: crypto.randomUUID(),
      day: DAY,
      doneAt: `${DAY} 23:58:00`,
      zone: "Africa/Lubumbashi",
    };
    expect(operationSchema.safeParse(valid).success).toBe(true);
    for (const patch of [
      { doneAt: null },
      { doneAt: "2026-12-31 00:10:00" },
      { zone: "Nowhere/City" },
      { day: "2026-02-30" },
    ]) {
      expect(operationSchema.safeParse({ ...valid, ...patch }).success).toBe(
        false,
      );
    }
  });
});
