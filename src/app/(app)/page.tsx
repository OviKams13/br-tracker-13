import Link from "next/link";
import { primaryButton } from "@/components/buttons";
import { withDb } from "@/db/client";
import { formatWeekdayDay } from "@/lib/dates";
import { requirePageAccess } from "@/lib/guard";
import { requestToday } from "@/lib/request-day";
import { getTodayState } from "@/services/overview";

export default async function OverviewPage() {
  await requirePageAccess();
  const today = await requestToday();
  const state = await withDb((db) => getTodayState(db, today));

  return (
    <main className="grid items-start gap-6 p-4 sm:p-6 lg:grid-cols-2">
      <h1 className="sr-only">Overview</h1>
      {/* With a current phase, the Today card comes in Plan Phase 5. */}
      {state !== "in-phase" && (
        <section className="flex flex-col rounded-md border">
          <h2 className="bg-surface flex flex-wrap items-baseline gap-x-3 rounded-t-md border-b px-4 py-3 text-sm font-semibold">
            Today
            <span className="text-muted font-normal">
              {formatWeekdayDay(today)}
            </span>
          </h2>
          <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-6 text-center">
            {state === "no-phase-yet" ? (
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
