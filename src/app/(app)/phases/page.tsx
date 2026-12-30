import type { Metadata } from "next";
import Link from "next/link";
import { primaryButton } from "@/components/buttons";
import { ChangeHistory } from "@/components/phases/change-history";
import { PastPhases } from "@/components/phases/past-phases";
import { PhaseCard } from "@/components/phases/phase-card";
import { withDb } from "@/db/client";
import { requirePageAccess } from "@/lib/guard";
import { requestToday } from "@/lib/request-day";
import { getChangeHistory, getPhasesView } from "@/services/overview";

export const metadata: Metadata = { title: "Phases · BR Tracker 13" };

export default async function PhasesPage() {
  await requirePageAccess();
  const today = await requestToday();
  const { view, changes } = await withDb(async (db) => ({
    view: await getPhasesView(db, today),
    changes: await getChangeHistory(db, today),
  }));
  const active = [view.current, view.planned].filter((p) => p !== null);

  return (
    <main className="mx-auto grid max-w-[1120px] items-start gap-8 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Phases</h1>
          <Link href="/phases/new" className={primaryButton}>
            New phase
          </Link>
        </div>
        {active.map((phase) => (
          <PhaseCard key={phase.id} phase={phase} today={today} />
        ))}
        {active.length === 0 && (
          <p className="text-muted rounded-md border p-4 text-sm">
            No current phase.
          </p>
        )}
        <PastPhases phases={view.past} />
      </div>
      <ChangeHistory changes={changes} />
    </main>
  );
}
