import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completions, phaseChanges, phases, sessions } from "@/db/schema";
import { createTestDb } from "@/test/db";
import {
  addSample,
  check,
  clearDb,
  history,
  phaseById,
  sessionNames,
} from "@/test/phases";
import { RuleError } from "./errors";
import { getChangeHistory, getPhasesView } from "./overview";
import { getTodayView } from "./completions";
import {
  cancelPlannedPhase,
  createPhase,
  endPhase,
  moveStartDate,
  renamePhase,
} from "./phases";

const TODAY = "2026-12-30";
let ctx: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  await clearDb(ctx.db);
});

describe("createPhase (E-08)", () => {
  it("creates the sessions in order, with their colours, and logs the start", async () => {
    const id = await addSample(ctx.db, "La marche", TODAY, TODAY);
    const rows = await ctx.db
      .select()
      .from(sessions)
      .orderBy(sessions.position);

    expect(rows.map((r) => [r.name, r.color, r.activeFrom])).toEqual([
      ["A", 0, TODAY],
      ["B", 1, TODAY],
      ["C", 2, TODAY],
    ]);
    expect((await phaseById(ctx.db, id)).endDate).toBeNull();
    expect(await history(ctx.db, TODAY)).toEqual(["Phase La marche started"]);
  });

  it("closes the previous phase the day before", async () => {
    const first = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await addSample(ctx.db, "Battle Word", TODAY, TODAY);

    expect((await phaseById(ctx.db, first)).endDate).toBe("2026-12-29");
    expect(await history(ctx.db, TODAY)).toEqual([
      "Phase Battle Word started",
      "Phase La marche ended",
      "Phase La marche started",
    ]);
  });

  it("refuses a start date that would overlap the previous phase", async () => {
    await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    for (const day of ["2026-10-12", "2026-09-01"]) {
      await expect(addSample(ctx.db, "Old", day, TODAY)).rejects.toThrow(
        RuleError,
      );
    }
    expect(await ctx.db.select().from(phases)).toHaveLength(1);
  });

  it("refuses to cut off checked days", async () => {
    const id = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await check(ctx.db, id, "A", "2026-12-20");

    await expect(
      addSample(ctx.db, "Next", "2026-12-20", TODAY),
    ).rejects.toThrow(/checked sessions/);
    expect((await phaseById(ctx.db, id)).endDate).toBeNull();
    await addSample(ctx.db, "Next", "2026-12-21", TODAY);
  });

  it("refuses an absurd date and too many sessions", async () => {
    for (const startDate of ["0202-12-30", "2028-01-01", "2026-02-30"]) {
      await expect(
        createPhase(
          ctx.db,
          { name: "X", startDate, sessions: [{ name: "A", color: 0 }] },
          TODAY,
        ),
      ).rejects.toThrow(RuleError);
    }
    await expect(
      createPhase(
        ctx.db,
        {
          name: "X",
          startDate: TODAY,
          sessions: Array(11).fill({ name: "A", color: 0 }),
        },
        TODAY,
      ),
    ).rejects.toThrow(RuleError);
  });
});

describe("planned phase (E-10)", () => {
  const LATER = "2027-01-05";

  it("keeps the current phase until the day before", async () => {
    const current = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await addSample(ctx.db, "Battle Word", LATER, TODAY);

    expect((await phaseById(ctx.db, current)).endDate).toBe("2027-01-04");
    expect((await getTodayView(ctx.db, TODAY)).state).toBe("in-phase");
    const view = await getPhasesView(ctx.db, TODAY);
    expect(view.current?.name).toBe("La marche");
    expect(view.planned?.name).toBe("Battle Word");
    expect(view.planned?.dayNumber).toBe(0);
    // Its lines appear on their day only.
    expect(await history(ctx.db, TODAY)).toEqual(["Phase La marche started"]);
  });

  it("accepts only one at a time", async () => {
    await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await addSample(ctx.db, "Battle Word", LATER, TODAY);
    for (const day of [TODAY, "2027-02-01"]) {
      await expect(addSample(ctx.db, "Third", day, TODAY)).rejects.toThrow(
        /already planned/,
      );
    }
  });

  it("can be cancelled, and the previous phase is reopened", async () => {
    const current = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    const planned = await addSample(ctx.db, "Battle Word", LATER, TODAY);

    await cancelPlannedPhase(ctx.db, planned, TODAY);

    expect((await phaseById(ctx.db, current)).endDate).toBeNull();
    expect(await ctx.db.select().from(phases)).toHaveLength(1);
    expect(await ctx.db.select().from(sessions)).toHaveLength(3);
    expect(
      (await ctx.db.select().from(phaseChanges)).map((c) => c.type),
    ).toEqual(["phase_started"]);
  });

  it("does not reopen a phase ended by hand, before or after planning", async () => {
    const current = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await endPhase(ctx.db, current, TODAY);
    let planned = await addSample(ctx.db, "Battle Word", LATER, TODAY);
    await cancelPlannedPhase(ctx.db, planned, TODAY);
    expect((await phaseById(ctx.db, current)).endDate).toBe(TODAY);

    await ctx.db
      .update(phases)
      .set({ endDate: null })
      .where(eq(phases.id, current));
    planned = await addSample(ctx.db, "Battle Word", LATER, TODAY);
    await endPhase(ctx.db, current, TODAY);
    await cancelPlannedPhase(ctx.db, planned, TODAY);
    expect((await phaseById(ctx.db, current)).endDate).toBe(TODAY);
  });

  it("cannot cancel a phase that has started", async () => {
    const id = await addSample(ctx.db, "La marche", TODAY, TODAY);
    await expect(cancelPlannedPhase(ctx.db, id, TODAY)).rejects.toThrow(
      RuleError,
    );
  });
});

describe("endPhase (E-09)", () => {
  it("makes today the last day and keeps it usable", async () => {
    const id = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await endPhase(ctx.db, id, TODAY);

    expect((await phaseById(ctx.db, id)).endDate).toBe(TODAY);
    expect((await getTodayView(ctx.db, TODAY)).state).toBe("in-phase");
    expect((await getTodayView(ctx.db, "2026-12-31")).state).toBe(
      "no-current-phase",
    );
    expect((await history(ctx.db, TODAY))[0]).toBe("Phase La marche ended");
    await expect(endPhase(ctx.db, id, TODAY)).rejects.toThrow(RuleError);
  });

  it("starts the next phase tomorrow without touching today", async () => {
    const id = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await check(ctx.db, id, "A", TODAY);
    await endPhase(ctx.db, id, TODAY);
    await expect(addSample(ctx.db, "Next", TODAY, TODAY)).rejects.toThrow(
      RuleError,
    );
    await addSample(ctx.db, "Next", "2026-12-31", TODAY);
    expect(await ctx.db.select().from(completions)).toHaveLength(1);
  });
});

describe("rename and start date (E-11)", () => {
  it("renames the phase everywhere", async () => {
    const id = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await endPhase(ctx.db, id, TODAY);
    await renamePhase(ctx.db, id, "The walk");

    expect((await phaseById(ctx.db, id)).name).toBe("The walk");
    expect(await history(ctx.db, TODAY)).toEqual([
      "Phase The walk ended",
      "Phase The walk started",
    ]);
  });

  it("moves earlier, with the sessions that started with the phase", async () => {
    const id = await addSample(ctx.db, "La marche", "2026-10-12", TODAY);
    await moveStartDate(ctx.db, id, "2026-10-01", TODAY);

    expect((await phaseById(ctx.db, id)).startDate).toBe("2026-10-01");
    expect(await sessionNames(ctx.db, id, "2026-10-01")).toEqual([
      "A",
      "B",
      "C",
    ]);
    const [started] = await getChangeHistory(ctx.db, TODAY);
    expect(started.effectiveDay).toBe("2026-10-01");
  });

  it("never moves later, nor over another phase", async () => {
    await addSample(ctx.db, "First", "2026-09-01", TODAY);
    const second = await addSample(ctx.db, "Second", "2026-10-12", TODAY);
    await expect(
      moveStartDate(ctx.db, second, "2026-10-13", TODAY),
    ).rejects.toThrow(/only move earlier/);
    await expect(
      moveStartDate(ctx.db, second, "2026-10-11", TODAY),
    ).rejects.toThrow(/overlaps First/);
  });
});

describe("empty database", () => {
  it("has no phase, no history", async () => {
    expect((await getTodayView(ctx.db, TODAY)).state).toBe("no-phase-yet");
    expect(await getPhasesView(ctx.db, TODAY)).toEqual({
      current: null,
      planned: null,
      past: [],
    });
    expect(await history(ctx.db, TODAY)).toEqual([]);
  });
});
