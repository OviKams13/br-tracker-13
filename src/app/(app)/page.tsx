import Link from "next/link";
import { primaryButton } from "@/components/buttons";
import { DayRefresh } from "@/components/day-refresh";
import { TodayCard } from "@/components/today/today-card";
import { withDb } from "@/db/client";
import { formatWeekdayDay } from "@/lib/dates";
import { requirePageAccess } from "@/lib/guard";
import { requestNow } from "@/lib/request-day";
import { getTodayView } from "@/services/completions";

export default async function OverviewPage() {
  await requirePageAccess();
  const now = await requestNow();
  const today = now.day;
  const view = await withDb((db) => getTodayView(db, today));

  return (
    <main className="grid items-start gap-6 p-4 sm:p-6 lg:grid-cols-2">
      <h1 className="sr-only">Overview</h1>
      <DayRefresh now={now.dateTime} />
      {view.state === "in-phase" ? (
        <TodayCard
          // A new day starts without the message of the day before.
          key={today}
          today={today}
          phaseName={view.phaseName}
          sessions={view.sessions}
        />
      ) : (
        <section className="flex flex-col rounded-md border">
          <h2 className="bg-surface flex flex-wrap items-baseline gap-x-3 rounded-t-md border-b px-4 py-3 text-sm font-semibold">
            Today
            <span className="text-muted font-normal">
              {formatWeekdayDay(today)}
            </span>
          </h2>
          <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-6 text-center">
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
    </main>
  );
}
