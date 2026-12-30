import { formatShortDay } from "@/lib/dates";
import { changeText } from "@/lib/phase-rules";
import type { Change } from "@/services/overview";

export function ChangeHistory({ changes }: { changes: Change[] }) {
  return (
    <aside>
      <h2 className="border-b pb-2 text-base">Change history</h2>
      {changes.length === 0 ? (
        <p className="text-muted mt-3 text-sm">No change yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-4">
          {changes.map((change) => (
            <li key={change.id} className="text-sm">
              <time
                dateTime={change.effectiveDay}
                className="text-muted block text-xs"
              >
                {formatShortDay(change.effectiveDay)}
              </time>
              {changeText(change)}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
