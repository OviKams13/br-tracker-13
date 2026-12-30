import Link from "next/link";
import { DayPanel } from "@/components/activity/day-panel";
import { Timeline } from "@/components/activity/timeline";
import { primaryButton } from "@/components/buttons";
import { DayRefresh } from "@/components/day-refresh";
import { ContributionGraph } from "@/components/graph/contribution-graph";
import { TodayCard } from "@/components/today/today-card";
import { TodayProvider } from "@/components/today/today-state";
import { withDb } from "@/db/client";
import { formatWeekdayDay, isDay } from "@/lib/dates";
import { requirePageAccess } from "@/lib/guard";
import { activityPages, overviewHref } from "@/lib/overview-url";
import { requestNow } from "@/lib/request-day";
import { getActivity } from "@/services/activity";
import { getTodayView } from "@/services/completions";
import { getDayDetail } from "@/services/days";
import { getGraphView } from "@/services/graph";

export default async function OverviewPage({ searchParams }: PageProps<"/">) {
  await requirePageAccess();
  const { year, day, pages: asked } = await searchParams;
  const now = await requestNow();
  const today = now.day;
  const pages = activityPages(asked);
  // A day to come, or anything that is not a day, opens nothing.
  const openDay =
    typeof day === "string" && isDay(day) && day <= today ? day : undefined;
  const { view, graph, activity, detail } = await withDb(async (db) => ({
    view: await getTodayView(db, today),
    graph: await getGraphView(db, today, year),
    // Always from today, whatever year the graph shows.
    activity: await getActivity(db, today, pages),
    detail: openDay ? await getDayDetail(db, openDay) : null,
  }));
  const query = { year: graph.year, day: openDay, pages };

  return (
    // In the order of a phone: Today, graph, then the activity.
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
        <ContributionGraph view={graph} query={query} />
      </TodayProvider>
      {/* On a PC it takes the height of the row and scrolls inside. */}
      <div className="min-w-0 lg:relative lg:col-start-2 lg:row-start-1">
        <section
          aria-labelledby="activity-title"
          className="flex flex-col gap-2 lg:absolute lg:inset-0"
        >
          <h2 id="activity-title" className="text-base">
            Contribution activity
          </h2>
          {detail && (
            <DayPanel
              key={detail.day}
              detail={detail}
              closeHref={overviewHref({ ...query, day: undefined })}
            />
          )}
          {/* A day takes its place on a PC; on a phone it stays behind the sheet. */}
          <div
            className={`flex flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1 ${detail ? "lg:hidden" : ""}`}
          >
            <Timeline
              activity={activity}
              moreHref={overviewHref({ ...query, pages: pages + 1 })}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
