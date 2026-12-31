import type { Metadata } from "next";
import Link from "@/components/link";
import { NewPhaseForm } from "@/components/phases/new-phase-form";
import { withDb } from "@/db/client";
import { addDays } from "@/lib/dates";
import { requirePageAccess } from "@/lib/guard";
import { requestToday } from "@/lib/request-day";
import { latestPhase } from "@/services/phases";
import { listOpenSessions } from "@/services/sessions";

export const metadata: Metadata = { title: "New phase · BR Tracker 13" };

export default async function NewPhasePage() {
  await requirePageAccess();
  const today = await requestToday();
  const previous = await withDb(async (db) => {
    const phase = await latestPhase(db);
    if (!phase) return null;
    const list = await listOpenSessions(db, phase.id);
    return {
      ...phase,
      sessions: list.map(({ name, color }) => ({ name, color })),
    };
  });

  const planned = previous !== null && previous.startDate > today;
  const open =
    previous !== null &&
    (previous.endDate === null || previous.endDate >= today);

  return (
    <main className="mx-auto max-w-[1120px] p-4 sm:p-6">
      <div className="max-w-[720px]">
        <h1 className="text-2xl font-semibold">New phase</h1>
        {planned ? (
          <p className="text-muted mt-2 text-sm">
            {previous.name} is already planned. Cancel it first, on{" "}
            <Link href="/phases" className="text-link">
              Phases
            </Link>
            .
          </p>
        ) : (
          <NewPhaseForm
            defaultStart={open ? addDays(today, 1) : today}
            previous={
              previous && {
                name: previous.name,
                open,
                sessions: previous.sessions,
              }
            }
          />
        )}
      </div>
    </main>
  );
}
