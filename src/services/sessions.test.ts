import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DraftSession } from "@/lib/phase-input";
import { createTestDb } from "@/test/db";
import {
  addSample,
  check,
  clearDb,
  history,
  phaseById,
  sessionNames,
  snapshot,
} from "@/test/phases";
import { RuleError } from "./errors";
import { endPhase, savePhaseEdit } from "./phases";
import { listOpenSessions, listSessions } from "./sessions";

const START = "2026-10-12";
const PAST = "2026-12-20";
const TODAY = "2026-12-30";
const TOMORROW = "2026-12-31";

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
  for (const name of ["A", "B"]) await check(ctx.db, phase, name, PAST);
});

/** Saves what the editor would send after `change` on the draft. */
async function edit(
  change: (draft: DraftSession[]) => DraftSession[],
  { id = phase, today = TODAY } = {},
) {
  const open = await listOpenSessions(ctx.db, id);
  const row = await phaseById(ctx.db, id);
  await savePhaseEdit(
    ctx.db,
    {
      phaseId: id,
      name: row.name,
      startDate: row.startDate,
      sessions: change(
        open.map(({ id, name, color }) => ({ id, name, color })),
      ),
      base: open.map(({ id, name, color }) => ({ id, name, color })),
    },
    today,
  );
}

const rename =
  (from: string, to: string, replaced = false) =>
  (draft: DraftSession[]) =>
    draft.map((s) => (s.name === from ? { ...s, name: to, replaced } : s));
const remove = (name: string) => (draft: DraftSession[]) =>
  draft.filter((s) => s.name !== name);
const add =
  (name: string, color = 3) =>
  (draft: DraftSession[]) => [...draft, { name, color }];
const paint = (name: string, color: number) => (draft: DraftSession[]) =>
  draft.map((s) => (s.name === name ? { ...s, color } : s));

const changes = [
  {
    title: "replace",
    change: rename("B", "H", true),
    after: ["A", "H", "C"],
    line: "B replaced by H",
  },
  {
    title: "rename",
    change: rename("B", "B2"),
    after: ["A", "B2", "C"],
    line: "B renamed to B2",
  },
  {
    title: "remove",
    change: remove("B"),
    after: ["A", "C"],
    line: "B removed",
  },
  {
    title: "add",
    change: add("D"),
    after: ["A", "B", "C", "D"],
    line: "D added",
  },
];

describe.each(changes)("$title", ({ change, after, line }) => {
  it("starts today and leaves past days identical", async () => {
    const before = await snapshot(ctx.db, phase, PAST);
    await edit(change);

    expect(await snapshot(ctx.db, phase, PAST)).toEqual(before);
    expect(await sessionNames(ctx.db, phase, TODAY)).toEqual(after);
    expect((await history(ctx.db, TODAY))[0]).toBe(line);
  });

  it("waits for tomorrow if the session is checked today", async () => {
    await check(ctx.db, phase, "B", TODAY);
    const past = await snapshot(ctx.db, phase, PAST);
    const today = await snapshot(ctx.db, phase, TODAY);
    await edit(change);

    expect(await snapshot(ctx.db, phase, PAST)).toEqual(past);
    expect(await sessionNames(ctx.db, phase, TOMORROW)).toEqual(after);
    // Adding does not concern B: it starts today.
    if (line !== "D added") {
      expect(await snapshot(ctx.db, phase, TODAY)).toEqual(today);
      expect(await history(ctx.db, TODAY)).not.toContain(line);
      expect((await history(ctx.db, TOMORROW))[0]).toBe(line);
    }
  });
});

describe("versions and colours", () => {
  it("keeps the colour and the place of a replaced session", async () => {
    await edit(rename("B", "H", true));
    const list = await listSessions(ctx.db, phase, TODAY);
    expect(list.map((s) => [s.name, s.color])).toEqual([
      ["A", 0],
      ["H", 1],
      ["C", 2],
    ]);
  });

  it("changes a row without a past day in place", async () => {
    await edit(add("D"));
    await edit(rename("D", "E"));
    await edit(remove("E"));
    expect(await sessionNames(ctx.db, phase, TODAY)).toEqual(["A", "B", "C"]);
    expect((await history(ctx.db, TODAY)).slice(0, 3)).toEqual(
      expect.arrayContaining(["D added", "D renamed to E", "E removed"]),
    );
  });

  it("renames again a session that only starts tomorrow", async () => {
    await check(ctx.db, phase, "B", TODAY);
    await edit(rename("B", "H", true));
    await edit(rename("H", "I"));
    expect(await sessionNames(ctx.db, phase, TODAY)).toEqual(["A", "B", "C"]);
    expect(await sessionNames(ctx.db, phase, TOMORROW)).toEqual([
      "A",
      "I",
      "C",
    ]);
  });

  it("saves the colour chosen for an added session", async () => {
    await edit(add("D", 8));
    const list = await listSessions(ctx.db, phase, TODAY);
    expect(list.find((s) => s.name === "D")?.color).toBe(8);
  });

  it("changes a colour in place, past days included, without a line", async () => {
    await check(ctx.db, phase, "B", TODAY);
    const before = await snapshot(ctx.db, phase, PAST);
    await edit(paint("B", 7));

    const after = await snapshot(ctx.db, phase, PAST);
    expect(after.checks).toEqual(before.checks);
    expect(after.list).toEqual(
      before.list.map((s) => (s.name === "B" ? { ...s, color: 7 } : s)),
    );
    expect(await history(ctx.db, TOMORROW)).toEqual([
      "Phase La marche started",
    ]);
  });

  it("gives a new colour to the new row only, with a replacement", async () => {
    await edit((draft) => paint("H", 7)(rename("B", "H", true)(draft)));
    const color = async (day: string, name: string) =>
      (await listSessions(ctx.db, phase, day)).find((s) => s.name === name)
        ?.color;
    expect(await color(PAST, "B")).toBe(1);
    expect(await color(TODAY, "H")).toBe(7);
  });

  it("allows the same colour twice", async () => {
    await edit(paint("B", 0));
    const list = await listOpenSessions(ctx.db, phase);
    expect(list.map((s) => s.color)).toEqual([0, 0, 2]);
  });

  it("refuses grey, which is never offered", async () => {
    await expect(edit(paint("B", 9))).rejects.toThrow(/9 colours/);
    await expect(edit(add("D", 9))).rejects.toThrow(/9 colours/);
  });

  it("refuses a draft made before a colour changed elsewhere", async () => {
    const stale = await listOpenSessions(ctx.db, phase);
    await edit(paint("B", 7));
    const items = stale.map(({ id, name, color }) => ({ id, name, color }));
    await expect(
      savePhaseEdit(
        ctx.db,
        {
          phaseId: phase,
          name: "La marche",
          startDate: START,
          sessions: items,
          base: items,
        },
        TODAY,
      ),
    ).rejects.toThrow(/changed somewhere else/);
  });

  it("reorders without a new version or a line", async () => {
    const before = await listOpenSessions(ctx.db, phase);
    await edit((draft) => [...draft].reverse());

    expect(await sessionNames(ctx.db, phase, TODAY)).toEqual(["C", "B", "A"]);
    const after = await listOpenSessions(ctx.db, phase);
    expect(after.map((s) => s.id).sort()).toEqual(
      before.map((s) => s.id).sort(),
    );
    expect(await history(ctx.db, TODAY)).toEqual(["Phase La marche started"]);
  });

  it("adds after every place already used, and can insert by reordering", async () => {
    await edit(remove("B"));
    await edit(add("D"));
    expect(await sessionNames(ctx.db, phase, TODAY)).toEqual(["A", "C", "D"]);
    await edit((draft) => [
      draft[0],
      { name: "E", color: 0 },
      ...draft.slice(1),
    ]);
    expect(await sessionNames(ctx.db, phase, TODAY)).toEqual([
      "A",
      "E",
      "C",
      "D",
    ]);
  });

  it("edits a planned phase from its start date", async () => {
    const later = await addSample(ctx.db, "Battle Word", "2027-01-05", TODAY);
    await edit(rename("B", "H", true), { id: later });
    expect(await sessionNames(ctx.db, later, "2027-01-05")).toEqual([
      "A",
      "H",
      "C",
    ]);
    expect(await listOpenSessions(ctx.db, later)).toHaveLength(3);
  });
});

describe("refusals", () => {
  it("keeps between 1 and 10 sessions", async () => {
    await expect(edit(() => [])).rejects.toThrow(RuleError);
    await expect(
      edit((draft) => [...draft, ...Array(8).fill({ name: "X", color: 0 })]),
    ).rejects.toThrow(/10 sessions at most/);
  });

  it("saves nothing when one part is refused", async () => {
    await expect(
      edit((draft) => [...draft, { id: draft[0].id, name: "twice", color: 0 }]),
    ).rejects.toThrow(RuleError);
    const open = await listOpenSessions(ctx.db, phase);
    await expect(
      savePhaseEdit(
        ctx.db,
        {
          phaseId: phase,
          name: "Renamed",
          startDate: START,
          sessions: [{ name: "Z", color: 0 }],
          base: open.slice(1),
        },
        TODAY,
      ),
    ).rejects.toThrow(/changed somewhere else/);
    expect((await phaseById(ctx.db, phase)).name).toBe("La marche");
  });

  it("refuses to edit a phase that has ended", async () => {
    await endPhase(ctx.db, phase, TODAY);
    await expect(edit(add("D"))).rejects.toThrow(/has ended/);
  });
});
