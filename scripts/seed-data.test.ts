import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { addDays, diffDays } from "@/lib/dates";
import { createTestDb } from "@/test/db";
import { buildSeed, seedDatabase } from "./seed-data";

const today = "2026-12-30";
let ctx: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.close();
});

describe("seed", () => {
  it("is accepted by the database, twice in a row", async () => {
    await seedDatabase(ctx.db, today);
    const data = await seedDatabase(ctx.db, today);
    expect(await ctx.db.select().from(phases)).toHaveLength(2);
    expect(await ctx.db.select().from(sessions)).toHaveLength(15);
    expect(await ctx.db.select().from(phaseChanges)).toHaveLength(4);
    expect(await ctx.db.select().from(completions)).toHaveLength(
      data.completions.length,
    );
  });

  // Leap years and New Year must not break the check constraints.
  it.each(["2027-01-01", "2028-02-29", "2028-03-01"])(
    "is accepted by the database on %s",
    async (day) => {
      await expect(seedDatabase(ctx.db, day)).resolves.toBeDefined();
    },
  );

  it("covers 12 months with empty, full and untimed days", () => {
    const data = buildSeed(today);
    const perDay = new Map<string, number>();
    for (const c of data.completions) {
      perDay.set(c.day, (perDay.get(c.day) ?? 0) + 1);
    }
    expect(data.phases[0].startDate).toBe(addDays(today, -364));
    expect(diffDays(data.phases[0].endDate!, data.phases[1].startDate)).toBe(8);
    // 185 + 172 days in a phase before today.
    expect(perDay.size).toBeLessThan(357);
    expect([...perDay.values()]).toContain(7);
    expect(Math.max(...perDay.values())).toBe(7);
    expect(perDay.has(today)).toBe(false);
    expect(data.completions.some((c) => c.doneAt === null)).toBe(true);
    expect(
      data.completions.some((c) => c.doneAt && !c.doneAt.startsWith(c.day)),
    ).toBe(true);
  });

  it("keeps the old session on the days before the replacement", () => {
    const data = buildSeed(today);
    const nameOn = (day: string) =>
      data.sessions.find(
        (s) =>
          s.phaseId === data.phases[1].id &&
          s.position === 2 &&
          s.activeFrom <= day &&
          (s.activeTo === null || day <= s.activeTo),
      )?.name;
    const replacedOn = data.changes[3].effectiveDay;
    expect(nameOn(addDays(replacedOn, -1))).toBe("Operating Systems");
    expect(nameOn(replacedOn)).toBe("DBMS");
  });
});
