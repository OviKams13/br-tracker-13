import { ChevronIcon } from "@/components/icons";
import { formatDayRange } from "@/lib/dates";
import type { PhaseSummary } from "@/services/overview";
import { SessionNames } from "./session-names";

/** Each row opens on the list of the last day of the phase. */
export function PastPhases({ phases }: { phases: PhaseSummary[] }) {
  if (phases.length === 0) return null;

  return (
    <section>
      <h2 className="mb-2 text-base">Past phases</h2>
      <div className="divide-y rounded-md border">
        {phases.map((phase) => (
          <details key={phase.id} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 text-sm [&::-webkit-details-marker]:hidden">
              <ChevronIcon className="text-muted shrink-0 group-open:rotate-90" />
              <span className="flex flex-col sm:flex-row sm:gap-3">
                <span className="font-semibold">{phase.name}</span>
                <span className="text-muted">
                  {formatDayRange(phase.startDate, phase.endDate!)}
                </span>
              </span>
              <span className="text-muted ml-auto shrink-0">
                {phase.completed}{" "}
                {phase.completed === 1 ? "session" : "sessions"}
              </span>
            </summary>
            <div className="border-t">
              <SessionNames sessions={phase.list} />
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
