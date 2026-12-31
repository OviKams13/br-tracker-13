import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completions } from "@/db/schema";
import type { Operation } from "@/lib/queue";
import { createTestDb } from "@/test/db";
import { addSample, clearDb } from "@/test/phases";
import { RuleError } from "./errors";
import { savePhaseEdit } from "./phases";
import { listOpenSessions, listSessions } from "./sessions";
import { answer, saveLate, saveLive } from "./sync";

const START = "2026-10-12";
const YESTERDAY = "2026-12-29";
const TODAY = "2026-12-30";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let phase: string;
let ids: Record<string, string>;

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  await clearDb(ctx.db);
  phase = await addSample(ctx.db, "La marche", START, TODAY);
  const list = await listSessions(ctx.db, phase, TODAY);
  ids = Object.fromEntries(list.map((s) => [s.name, s.id]));
});

const op = (
  type: Operation["type"],
  time = "09:00:00",
  day = TODAY,
  name = "A",
): Operation => ({
  id: crypto.randomUUID(),
  type,
  sessionId: ids[name],
  day,
  doneAt: type === "uncheck" ? null : `${day} ${time}`,
  zone: "Africa/Lubumbashi",
});

const stored = async () =>
  (await ctx.db.select().from(completions))
    .map((c) => [c.day, c.doneAt])
    .sort();

describe("a write sent later (E-16)", () => {
  it("keeps the day and the time of the click", async () => {
    await saveLate(ctx.db, op("check", "23:58:00", YESTERDAY), TODAY);
    expect(await stored()).toEqual([[YESTERDAY, `${YESTERDAY} 23:58:00`]]);
  });

  it("changes nothing when sent twice", async () => {
    const check = op("check");
    const first = await saveLate(ctx.db, check, TODAY);
    expect(await saveLate(ctx.db, check, TODAY)).toEqual(first);
    expect(await stored()).toHaveLength(1);

    const uncheck = op("uncheck");
    await saveLate(ctx.db, uncheck, TODAY);
    await saveLate(ctx.db, uncheck, TODAY);
    expect(await stored()).toEqual([]);
  });

  it("counts for yesterday once, and the check sent again stays there", async () => {
    const check = op("check", "00:10:00");
    const moved = op("yesterday", "00:10:00");
    await saveLate(ctx.db, check, TODAY);
    await saveLate(ctx.db, moved, TODAY);
    await saveLate(ctx.db, moved, TODAY);
    await saveLate(ctx.db, check, TODAY);
    expect(await stored()).toEqual([[YESTERDAY, `${TODAY} 00:10:00`]]);
  });

  it("keeps the first check of the same session on two devices", async () => {
    await saveLive(ctx.db, op("check"), {
      day: TODAY,
      dateTime: `${TODAY} 08:00:00`,
    });
    const late = await saveLate(ctx.db, op("check", "09:00:00"), TODAY);
    expect(late.doneAt).toBe(`${TODAY} 08:00:00`);
    expect(await stored()).toHaveLength(1);
  });

  it("accepts a day of 30 days ago, not of 31, nor a day to come", async () => {
    await saveLate(ctx.db, op("check", "09:00:00", "2026-11-30"), TODAY);
    for (const day of ["2026-11-29", "2026-12-31"]) {
      await expect(
        saveLate(ctx.db, op("check", "09:00:00", day), TODAY),
      ).rejects.toThrow(RuleError);
    }
    expect(await stored()).toHaveLength(1);
  });

  it("refuses a session that is not in the list any more", async () => {
    const check = op("check", "09:00:00", TODAY, "B");
    const open = await listOpenSessions(ctx.db, phase);
    const list = open.map(({ id, name, color }) => ({ id, name, color }));
    await savePhaseEdit(
      ctx.db,
      {
        phaseId: phase,
        name: "La marche",
        startDate: START,
        sessions: list.filter((s) => s.name !== "B"),
        base: list,
      },
      TODAY,
    );
    expect(await answer(() => saveLate(ctx.db, check, TODAY))).toEqual({
      refused: "This session is not in the list of that day.",
    });
    expect(await stored()).toEqual([]);
  });
});
