"use client";

/**
 * The graph, its title, the year buttons and the streak line. Today follows the
 * checkboxes; the other days are what the server read.
 */
import Link from "@/components/link";
import { useToday } from "@/components/today/today-state";
import { plural } from "@/lib/graph";
import { level } from "@/lib/levels";
import type { OverviewQuery } from "@/lib/overview-url";
import { streakLine, totalSessions } from "@/lib/stats";
import type { GraphView } from "@/lib/views";
import { levelColor, Squares } from "./squares";

export function ContributionGraph({
  view,
  query,
}: {
  view: GraphView;
  query: OverviewQuery;
}) {
  const { rows } = useToday();
  const { todayDay } = view;
  const today = rows.length
    ? { ...todayDay, done: rows.filter((s) => s.checked).length }
    : todayDay;
  const days = view.days.map((d) => (d.day === today.day ? today : d));
  const total = totalSessions(days);
  const { current, longest, fullDays } = streakLine(view.past, today);
  const shownYear = view.year ?? Number(view.today.slice(0, 4));

  return (
    <section
      aria-labelledby="graph-title"
      className="flex min-w-0 flex-col gap-2 lg:col-span-2 lg:row-start-2"
    >
      <h2 id="graph-title" className="text-base">
        {plural(total, "session")}{" "}
        {view.year === null ? "in the last year" : `in ${view.year}`}
      </h2>
      <div className="flex flex-col gap-2 lg:flex-row lg:gap-4">
        {/* After the graph on a PC, above it on a phone. */}
        <div className="relative lg:order-last lg:w-24 lg:shrink-0">
          <nav
            aria-label="Year"
            className="flex gap-2 overflow-x-auto lg:absolute lg:inset-0 lg:flex-col lg:gap-1 lg:overflow-y-auto"
          >
            {view.years.map((year) => (
              <Link
                key={year}
                href={`/?year=${year}`}
                scroll={false}
                aria-current={year === shownYear ? "true" : undefined}
                className={`flex h-11 shrink-0 items-center rounded-md px-4 text-xs lg:h-8 ${
                  year === shownYear ? "bg-accent" : "text-muted"
                }`}
              >
                {year}
              </Link>
            ))}
          </nav>
        </div>

        <div className="@container flex min-w-0 flex-1 flex-col gap-2 rounded-md border px-3 py-2">
          <Squares days={days} query={query} />
          <div className="text-muted flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
            <p>
              Current streak: {plural(current, "day")} · Longest streak:{" "}
              {plural(longest, "day")} · {plural(fullDays, "full day")}
            </p>
            <p className="flex items-center gap-1">
              <span className="mr-1">Less</span>
              {([0, 1, 2, 3, 4, 5, 6, 7] as const).map((n) => (
                <span
                  key={n}
                  aria-hidden="true"
                  className="size-3 rounded-[3px] border border-white/5"
                  style={{ backgroundColor: levelColor(level(n, 7)) }}
                />
              ))}
              <span className="ml-1">More</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
