import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { completions, phaseChanges, phases, sessions } from "./schema";

let ctx: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

beforeEach(async () => {
  await ctx.db.delete(completions);
  await ctx.db.delete(phaseChanges);
  await ctx.db.delete(sessions);
  await ctx.db.delete(phases);
});

/** Drizzle wraps the Postgres error: the constraint name is in its cause. */
async function expectViolation(
  query: PromiseLike<unknown>,
  constraint: string,
) {
  await expect(Promise.resolve(query)).rejects.toMatchObject({
    cause: { constraint },
  });
}

function addPhase(startDate: string, endDate: string | null = null) {
  return ctx.db
    .insert(phases)
    .values({ name: "La marche", startDate, endDate })
    .returning();
}

async function addSession() {
  const [phase] = await addPhase("2026-10-12");
  const [session] = await ctx.db
    .insert(sessions)
    .values({
      phaseId: phase.id,
      name: "DBMS",
      color: 0,
      position: 0,
      activeFrom: "2026-10-12",
    })
    .returning();
  return session;
}

describe("phases", () => {
  it("refuses two phases on the same day, first and last included", async () => {
    await addPhase("2026-01-01", "2026-03-31");
    await expectViolation(addPhase("2026-03-31"), "phases_no_overlap");
  });

  it("accepts a phase starting the day after", async () => {
    await addPhase("2026-01-01", "2026-03-31");
    await expect(addPhase("2026-04-01")).resolves.toHaveLength(1);
  });

  it("allows only one open phase", async () => {
    await addPhase("2026-01-01");
    await expectViolation(addPhase("2027-01-01"), "phases_no_overlap");
  });

  it("refuses an end before the start", async () => {
    await expectViolation(
      addPhase("2026-02-01", "2026-01-31"),
      "phases_dates_ok",
    );
  });

  it("refuses a blank name", async () => {
    await expectViolation(
      ctx.db.insert(phases).values({ name: "   ", startDate: "2026-01-01" }),
      "phases_name_ok",
    );
  });
});

describe("completions", () => {
  it("reads days and times back as the strings written", async () => {
    const { id: sessionId } = await addSession();
    const [row] = await ctx.db
      .insert(completions)
      .values({ sessionId, day: "2026-12-29", doneAt: "2026-12-30 00:10:00" })
      .returning();
    expect(row.day).toBe("2026-12-29");
    expect(row.doneAt).toBe("2026-12-30 00:10:00");
  });

  it("refuses a second check of the same session on a day", async () => {
    const { id: sessionId } = await addSession();
    const check = { sessionId, day: "2026-12-29" };
    await ctx.db.insert(completions).values(check);
    await expectViolation(
      ctx.db.insert(completions).values(check),
      "completions_once_per_day",
    );
  });

  it.each([
    ["2026-12-29 00:00:00", true],
    ["2026-12-30 03:59:59", true],
    ["2026-12-28 23:59:59", false],
    ["2026-12-30 04:00:00", false],
  ])("done_at %s for December 29: accepted %s", async (doneAt, accepted) => {
    const { id: sessionId } = await addSession();
    const insert = ctx.db
      .insert(completions)
      .values({ sessionId, day: "2026-12-29", doneAt });
    if (accepted) await insert;
    else await expectViolation(insert, "completions_time_ok");
  });
});
