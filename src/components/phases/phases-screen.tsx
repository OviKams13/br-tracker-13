/** The Phases page, from the server online and from the device offline. */
import { NewPhaseLink } from "@/components/offline/needs-internet";
import type { Change, PhasesView } from "@/lib/views";
import { ChangeHistory } from "./change-history";
import { PastPhases } from "./past-phases";
import { PhaseCard } from "./phase-card";

type Props = { view: PhasesView; changes: Change[]; today: string };

export function PhasesScreen({ view, changes, today }: Props) {
  const active = [view.current, view.planned].filter((p) => p !== null);

  return (
    <main className="mx-auto grid max-w-[1120px] items-start gap-8 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Phases</h1>
          <NewPhaseLink />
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
