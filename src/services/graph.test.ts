/** The pure functions against the SQL of ERD §4, on the sample data. */
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDatabase } from "../../scripts/seed-data";
import { addDays } from "@/lib/dates";
import { isFullDay, streakLine } from "@/lib/stats";
import { createTestDb } from "@/test/db";
import { clearDb } from "@/test/phases";
import { getGraphView } from "./graph";

const TODAY = "2026-12-29";

let test: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  test = await createTestDb();
});
afterAll(() => test.close());

async function sqlDays(from: string, to: string) {
  const result = await test.db.execute(sql`
    SELECT d::date::text AS day, p.id AS phase_id,
           count(s.id)::int AS total, count(c.id)::int AS done
    FROM generate_series(${from}::date, ${to}::date, interval '1 day') AS d
    LEFT JOIN phases p
      ON d::date >= p.start_date AND (p.end_date IS NULL OR d::date <= p.end_date)
    LEFT JOIN sessions s
      ON s.phase_id = p.id AND d::date >= s.active_from
     AND (s.active_to IS NULL OR d::date <= s.active_to)
    LEFT JOIN completions c ON c.session_id = s.id AND c.day = d::date
    GROUP BY d, p.id
    ORDER BY d`);
  return (result.rows as Record<string, unknown>[]).map((row) => ({
    day: row.day as string,
    inPhase: row.phase_id !== null,
    done: row.done as number,
    total: row.total as number,
  }));
}

async function sqlStreaks(today: string) {
  const result = await test.db.execute(sql`
    WITH active AS (
      SELECT DISTINCT day FROM completions WHERE day <= ${today}::date
    ), runs AS (
      SELECT day, day - (row_number() OVER (ORDER BY day))::int AS grp FROM active
    ), groups AS (
      SELECT max(day) AS last_day, count(*)::int AS len FROM runs GROUP BY grp
    )
    SELECT coalesce(max(len) FILTER (WHERE last_day >= ${today}::date - 1), 0)
             AS current,
           coalesce(max(len), 0) AS longest
    FROM groups`);
  const [row] = result.rows as Record<string, unknown>[];
  return { current: Number(row.current), longest: Number(row.longest) };
}

describe("graph of the sample data", () => {
  beforeAll(async () => {
    await clearDb(test.db);
    await seedDatabase(test.db, TODAY);
  });

  it.each([undefined, "2026", "2025"])(
    "has the days of the SQL for the view %s",
    async (year) => {
      const view = await getGraphView(test.db, TODAY, year);
      const { day: from } = view.days[0];
      const { day: to } = view.days.at(-1)!;
      expect(view.days).toEqual(await sqlDays(from, to));
    },
  );

  // Days around the end of a phase, the gap, and the last weeks.
  it.each([-182, -175, -100, -45, -1, 0, 1, 2])(
    "has the streaks and full days of the SQL, %i days from today",
    async (offset) => {
      const today = addDays(TODAY, offset);
      const view = await getGraphView(test.db, today);
      const full = (await sqlDays("2025-01-01", today)).filter(isFullDay);
      expect(streakLine(view.past, view.todayDay)).toEqual({
        ...(await sqlStreaks(today)),
        fullDays: full.length,
      });
    },
  );

  it("ignores a year that has no button", async () => {
    for (const year of ["1999", "2027", "abc", ["2026"]]) {
      expect((await getGraphView(test.db, TODAY, year)).year).toBeNull();
    }
    expect((await getGraphView(test.db, TODAY, "2025")).years).toEqual([
      2026, 2025,
    ]);
  });

  it("keeps the whole history in the streak line of another year", async () => {
    const view = await getGraphView(test.db, TODAY, "2025");
    expect(view.past).toEqual((await getGraphView(test.db, TODAY)).past);
    expect(view.todayDay.day).toBe(TODAY);
  });
});

describe("empty database", () => {
  it("draws a year of empty squares", async () => {
    await clearDb(test.db);
    const view = await getGraphView(test.db, TODAY);
    expect(view.years).toEqual([2026]);
    expect(view.days.every((d) => !d.inPhase && d.done === 0)).toBe(true);
    expect(view.past).toEqual({ run: 0, longest: 0, fullDays: 0 });
  });
});
