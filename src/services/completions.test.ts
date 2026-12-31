import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completions } from "@/db/schema";
import type { LocalNow } from "@/lib/dates";
import { createTestDb } from "@/test/db";
import { addSample, check, clearDb, snapshot } from "@/test/phases";
import {
  checkSession,
  countForYesterday,
  getTodayView,
  uncheckSession,
} from "./completions";
import { RuleError } from "./errors";
import { endPhase, savePhaseEdit } from "./phases";
import { listOpenSessions, listSessions } from "./sessions";

const START = "2026-10-12";
const YESTERDAY = "2026-12-29";
const TODAY = "2026-12-30";

const at = (time: string, day = TODAY): LocalNow => ({
  day,
  dateTime: `${day} ${time}`,
});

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

async function rows(today = TODAY) {
  const view = await getTodayView(ctx.db, today);
  if (view.state !== "in-phase") throw new Error(view.state);
  return view.sessions;
}
const row = async (name: string, today = TODAY) =>
  (await rows(today)).find((s) => s.name === name)!;
const stored = (name: string) =>
  ctx.db
    .select({ day: completions.day, doneAt: completions.doneAt })
    .from(completions)
    .where(eq(completions.sessionId, ids[name]));

describe("the list of today", () => {
  it("has the sessions in order, unchecked", async () => {
    expect((await rows()).map((s) => [s.name, s.checked])).toEqual([
      ["A", false],
      ["B", false],
      ["C", false],
    ]);
  });

  it("tells the two states without a current phase", async () => {
    await clearDb(ctx.db);
    expect(await getTodayView(ctx.db, TODAY)).toEqual({
      state: "no-phase-yet",
    });
    await addSample(ctx.db, "Later", "2027-01-05", TODAY);
    expect(await getTodayView(ctx.db, TODAY)).toEqual({
      state: "no-current-phase",
    });
  });

  it("stays usable on the last day of a phase", async () => {
    await endPhase(ctx.db, phase, TODAY);
    await checkSession(ctx.db, ids.A, at("10:00:00"));
    expect((await row("A")).checked).toBe(true);
    expect(await getTodayView(ctx.db, "2026-12-31")).toEqual({
      state: "no-current-phase",
    });
    await expect(
      checkSession(ctx.db, ids.A, at("10:00:00", "2026-12-31")),
    ).rejects.toThrow(RuleError);
  });
});

describe("check and uncheck", () => {
  it("saves the day and the local time", async () => {
    await checkSession(ctx.db, ids.A, at("07:02:11"));
    expect(await row("A")).toMatchObject({
      checked: true,
      doneAt: `${TODAY} 07:02:11`,
    });
  });

  it("ignores a second check and keeps the first time", async () => {
    await checkSession(ctx.db, ids.A, at("07:00:00"));
    await checkSession(ctx.db, ids.A, at("09:00:00"));
    expect(await stored("A")).toEqual([
      { day: TODAY, doneAt: `${TODAY} 07:00:00` },
    ]);
  });

  it("unchecks today only", async () => {
    await check(ctx.db, phase, "A", YESTERDAY);
    await checkSession(ctx.db, ids.A, at("07:00:00"));
    await uncheckSession(ctx.db, ids.A, at("07:05:00"));
    await uncheckSession(ctx.db, ids.A, at("07:06:00"));
    expect((await stored("A")).map((c) => c.day)).toEqual([YESTERDAY]);
  });

  it("refuses a session that is not in today's list", async () => {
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
    await expect(checkSession(ctx.db, ids.B, at("10:00:00"))).rejects.toThrow(
      RuleError,
    );
  });

  it("counts for the new day after midnight", async () => {
    await checkSession(ctx.db, ids.A, at("00:00:00"));
    expect(await stored("A")).toEqual([
      { day: TODAY, doneAt: `${TODAY} 00:00:00` },
    ]);
  });
});

describe("count for yesterday", () => {
  it.each(["00:00:00", "00:10:00", "03:59:59"])(
    "is offered for a check at %s and keeps its time",
    async (time) => {
      await checkSession(ctx.db, ids.A, at(time));
      expect((await row("A")).canCountForYesterday).toBe(true);

      await countForYesterday(ctx.db, ids.A, at("12:00:00"));
      expect(await stored("A")).toEqual([
        { day: YESTERDAY, doneAt: `${TODAY} ${time}` },
      ]);
      expect((await row("A")).checked).toBe(false);
      expect((await snapshot(ctx.db, phase, YESTERDAY)).checks).toHaveLength(1);
    },
  );

  async function refused(name: string, now = at("12:00:00")) {
    const before = await stored(name);
    expect((await row(name)).canCountForYesterday).toBe(false);
    await expect(countForYesterday(ctx.db, ids[name], now)).rejects.toThrow(
      RuleError,
    );
    expect(await stored(name)).toEqual(before);
  }

  it("is not offered from 04:00", async () => {
    await checkSession(ctx.db, ids.A, at("04:00:00"));
    await refused("A");
  });

  it("is not offered without a check today", async () => {
    await refused("A");
  });

  it("is not offered if already checked yesterday", async () => {
    await check(ctx.db, phase, "A", YESTERDAY);
    await checkSession(ctx.db, ids.A, at("00:10:00"));
    await refused("A");
  });

  it("is not offered on the first day of a phase", async () => {
    await clearDb(ctx.db);
    phase = await addSample(ctx.db, "New", TODAY, TODAY);
    ids.A = (await listSessions(ctx.db, phase, TODAY))[0].id;
    await checkSession(ctx.db, ids.A, at("00:10:00"));
    await refused("A");
  });

  it("is offered across the new year", async () => {
    await checkSession(ctx.db, ids.A, at("00:10:00", "2027-01-01"));
    await countForYesterday(ctx.db, ids.A, at("00:11:00", "2027-01-01"));
    expect((await stored("A"))[0].day).toBe("2026-12-31");
  });
});
