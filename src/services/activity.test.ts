import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completions } from "@/db/schema";
import { addDays } from "@/lib/dates";
import { changeText } from "@/lib/phase-rules";
import { createTestDb } from "@/test/db";
import { addSample, check, clearDb } from "@/test/phases";
import { getActivity } from "./activity";
import { endPhase } from "./phases";
import { listSessions } from "./sessions";

const START = "2026-10-12";
const TODAY = "2026-12-30";

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let phase: string;

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  await clearDb(ctx.db);
  phase = await addSample(ctx.db, "La marche", START, TODAY);
});

describe("activity", () => {
  it("is empty on an empty database", async () => {
    await clearDb(ctx.db);
    expect(await getActivity(ctx.db, TODAY)).toEqual({
      days: [],
      hasMore: false,
    });
  });

  it("skips the days with nothing, newest first", async () => {
    await check(ctx.db, phase, "A", "2026-12-28");
    const { days, hasMore } = await getActivity(ctx.db, TODAY);
    expect(days.map((d) => d.day)).toEqual(["2026-12-28", START]);
    expect(days[0]).toMatchObject({ phaseName: "La marche", changes: [] });
    expect(days[1].changes.map(changeText)).toEqual([
      "Phase La marche started",
    ]);
    expect(days[1].checks).toEqual([]);
    expect(hasMore).toBe(false);
  });

  it("puts the latest session first and those without a time last", async () => {
    const [a, b, c] = await listSessions(ctx.db, phase, TODAY);
    await ctx.db.insert(completions).values([
      { sessionId: a.id, day: TODAY, doneAt: null },
      { sessionId: b.id, day: TODAY, doneAt: `${TODAY} 07:00:00` },
      { sessionId: c.id, day: TODAY, doneAt: `${TODAY} 16:00:00` },
    ]);
    const { days } = await getActivity(ctx.db, TODAY);
    expect(days[0].checks.map((s) => s.name)).toEqual(["C", "B", "A"]);
  });

  it("gives 10 days, then 10 more", async () => {
    for (let i = 0; i < 20; i++) {
      await check(ctx.db, phase, "A", addDays(TODAY, -i));
    }
    const first = await getActivity(ctx.db, TODAY);
    expect(first.days).toHaveLength(10);
    expect(first.hasMore).toBe(true);
    expect(first.days[9].day).toBe(addDays(TODAY, -9));

    const two = await getActivity(ctx.db, TODAY, 2);
    expect(two.days).toHaveLength(20);
    // The day the phase started is still to come.
    expect(two.hasMore).toBe(true);
    const all = await getActivity(ctx.db, TODAY, 3);
    expect(all.days).toHaveLength(21);
    expect(all.hasMore).toBe(false);
  });

  it("shows a change on its day only once that day has come", async () => {
    await endPhase(ctx.db, phase, TODAY);
    await addSample(ctx.db, "Next", "2026-12-31", TODAY);
    const texts = async (today: string) =>
      (await getActivity(ctx.db, today)).days.flatMap((d) =>
        d.changes.map(changeText),
      );
    expect(await texts(TODAY)).not.toContain("Phase Next started");
    expect(await texts("2026-12-31")).toContain("Phase Next started");
  });
});
