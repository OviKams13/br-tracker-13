import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completions } from "@/db/schema";
import { createTestDb } from "@/test/db";
import { addSample, check, clearDb } from "@/test/phases";
import { getDayDetail, saveDay } from "./days";
import { RuleError } from "./errors";
import { listSessions } from "./sessions";

const START = "2026-10-12";
const PAST = "2026-12-28";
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

const save = (name: string, checked: boolean, time = "", day = PAST) =>
  saveDay(
    ctx.db,
    { day, changes: [{ sessionId: ids[name], checked, time }] },
    TODAY,
  );

const stored = async (name: string, day = PAST) =>
  (
    await ctx.db
      .select({ doneAt: completions.doneAt })
      .from(completions)
      .where(
        and(eq(completions.sessionId, ids[name]), eq(completions.day, day)),
      )
  ).map((c) => c.doneAt);

describe("the detail of a day", () => {
  it("lists the sessions of that day with their checks", async () => {
    await check(ctx.db, phase, "B", PAST);
    const detail = await getDayDetail(ctx.db, PAST);
    expect(detail.phaseName).toBe("La marche");
    expect(detail.sessions.map((s) => [s.name, s.checked, s.time])).toEqual([
      ["A", false, ""],
      ["B", true, "09:00"],
      ["C", false, ""],
    ]);
  });

  it("is empty outside every phase", async () => {
    expect(await getDayDetail(ctx.db, "2026-10-11")).toEqual({
      day: "2026-10-11",
      phaseName: null,
      sessions: [],
    });
  });
});

describe("edit a past day", () => {
  it("checks with a time set on the day itself", async () => {
    await save("A", true, "06:51");
    expect(await stored("A")).toEqual([`${PAST} 06:51:00`]);
  });

  it("saves an empty time as null", async () => {
    await save("A", true);
    expect(await stored("A")).toEqual([null]);
    await save("A", true, "07:00");
    await save("A", true);
    expect(await stored("A")).toEqual([null]);
  });

  it("unchecks, that day only", async () => {
    await check(ctx.db, phase, "A", PAST);
    await check(ctx.db, phase, "A", TODAY);
    await save("A", false);
    expect(await stored("A")).toEqual([]);
    expect(await stored("A", TODAY)).toHaveLength(1);
  });

  it("keeps the full date and time when the time is unchanged", async () => {
    // As after "Count for yesterday instead": the time is on the next day.
    const doneAt = "2026-12-29 00:10:42";
    await ctx.db
      .insert(completions)
      .values({ sessionId: ids.A, day: PAST, doneAt });
    await save("A", true, "00:10");
    expect(await stored("A")).toEqual([doneAt]);
    await save("A", true, "00:11");
    expect(await stored("A")).toEqual([`${PAST} 00:11:00`]);
  });

  it("leaves the rows that were not sent", async () => {
    await check(ctx.db, phase, "B", PAST);
    await save("A", true, "08:00");
    expect(await stored("B")).toEqual([`${PAST} 09:00:00`]);
  });

  it("accepts today", async () => {
    await save("A", true, "07:00", TODAY);
    expect(await stored("A", TODAY)).toEqual([`${TODAY} 07:00:00`]);
  });

  it("refuses a day to come", async () => {
    await expect(save("A", true, "", "2026-12-31")).rejects.toThrow(RuleError);
    expect(await stored("A", "2026-12-31")).toEqual([]);
  });

  it("refuses a day without a phase", async () => {
    await expect(save("A", true, "", "2026-10-11")).rejects.toThrow(RuleError);
  });

  it("saves nothing if one session is not in the list of that day", async () => {
    await expect(
      saveDay(
        ctx.db,
        {
          day: PAST,
          changes: [
            { sessionId: ids.A, checked: true, time: "" },
            { sessionId: crypto.randomUUID(), checked: true, time: "" },
          ],
        },
        TODAY,
      ),
    ).rejects.toThrow(RuleError);
    expect(await stored("A")).toEqual([]);
  });
});
