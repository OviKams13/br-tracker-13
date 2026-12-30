import Link from "next/link";
import { primaryButton } from "@/components/buttons";
import { DayRefresh } from "@/components/day-refresh";
import { ContributionGraph } from "@/components/graph/contribution-graph";
import { TodayCard } from "@/components/today/today-card";
import { TodayProvider } from "@/components/today/today-state";
import { withDb } from "@/db/client";
import { formatWeekdayDay } from "@/lib/dates";
import { requirePageAccess } from "@/lib/guard";
import { requestNow } from "@/lib/request-day";
import { getTodayView } from "@/services/completions";
import { getGraphView } from "@/services/graph";

export default async function OverviewPage({ searchParams }: PageProps<"/">) {
  await requirePageAccess();
  const { year } = await searchParams;
  const now = await requestNow();
  const today = now.day;
  const { view, graph } = await withDb(async (db) => ({
    view: await getTodayView(db, today),
    graph: await getGraphView(db, today, year),
  }));

  return (
    // In the order of a phone: Today, graph, then the activity (Plan Phase 7).
    <main
      data-fit
      className="fit:min-h-0 fit:flex-1 fit:grid-rows-[minmax(0,1fr)_auto] fit:py-4 grid gap-6 p-4 sm:p-6 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-4"
    >
      <h1 className="sr-only">Overview</h1>
      <DayRefresh now={now.dateTime} />
      <TodayProvider
        // A new day starts without the message of the day before.
        key={today}
        sessions={view.state === "in-phase" ? view.sessions : []}
      >
        {view.state === "in-phase" ? (
          <TodayCard today={today} phaseName={view.phaseName} />
        ) : (
          <section className="fit:min-h-0 fit:self-stretch flex flex-col rounded-md border lg:col-start-1 lg:row-start-1 lg:self-start">
            <h2 className="bg-surface flex flex-wrap items-baseline gap-x-3 rounded-t-md border-b px-4 py-3 text-sm font-semibold">
              Today
              <span className="text-muted font-normal">
                {formatWeekdayDay(today)}
              </span>
            </h2>
            <div className="fit:min-h-0 fit:flex-1 fit:overflow-y-auto flex min-h-80 flex-col items-center justify-center gap-3 p-6 text-center">
              {view.state === "no-phase-yet" ? (
                <>
                  <p className="text-xl font-semibold">No phase yet</p>
                  <p className="text-muted max-w-80 text-sm">
                    A phase is the list of sessions you repeat every day. Create
                    one to start checking sessions.
                  </p>
                </>
              ) : (
                <p className="text-xl font-semibold">No current phase</p>
              )}
              <Link href="/phases/new" className={primaryButton}>
                New phase
              </Link>
            </div>
          </section>
        )}
        <ContributionGraph view={graph} />
      </TodayProvider>
      {/* The place of the contribution activity (Plan Phase 7) */}
      <div className="hidden lg:col-start-2 lg:row-start-1 lg:block" />
    </main>
  );
}
