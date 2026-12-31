/** The activity by day, newest first, with the phase changes (F9). */
import { sessionColor } from "@/lib/session-colors";
import Link from "@/components/link";
import { greyButton } from "@/components/buttons";
import { CheckIcon, PhasesIcon } from "@/components/icons";
import { formatLongDay, formatTime } from "@/lib/dates";
import { plural } from "@/lib/graph";
import { changeText } from "@/lib/phase-rules";
import type { Activity, ActivityDay } from "@/lib/views";

/** A round icon on the vertical line, and its content beside it. */
function Entry({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 py-2">
      <span className="bg-button text-muted z-10 flex size-8 shrink-0 items-center justify-center rounded-full">
        {icon}
      </span>
      <div className="min-w-0 flex-1 pt-1.5 text-sm">{children}</div>
    </div>
  );
}

function Day({ day, changes, phaseName, checks }: ActivityDay) {
  return (
    <li>
      <h3 className="after:bg-border flex items-center gap-2 text-xs font-semibold after:h-px after:flex-1">
        {formatLongDay(day)}
      </h3>
      <div className="before:bg-border relative before:absolute before:inset-y-0 before:left-[15px] before:w-0.5">
        {changes.map((change) => (
          <Entry key={change.id} icon={<PhasesIcon />}>
            <p className="break-words">{changeText(change)}</p>
          </Entry>
        ))}
        {checks.length > 0 && (
          <Entry icon={<CheckIcon />}>
            <p className="break-words">
              Completed {plural(checks.length, "session")} in {phaseName}
            </p>
            <ul className="mt-1">
              {checks.map((check) => (
                <li key={check.id} className="flex items-center gap-2 py-0.5">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: sessionColor(check.color).hex }}
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {check.name}
                  </span>
                  <span className="text-muted text-xs tabular-nums">
                    {check.doneAt ? formatTime(check.doneAt) : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </Entry>
        )}
      </div>
    </li>
  );
}

export function Timeline({
  activity,
  moreHref,
}: {
  activity: Activity;
  moreHref: string;
}) {
  if (activity.days.length === 0) {
    return <p className="text-muted text-sm">No activity yet.</p>;
  }
  return (
    <>
      <ol className="flex flex-col gap-1">
        {activity.days.map((day) => (
          <Day key={day.day} {...day} />
        ))}
      </ol>
      {activity.hasMore && (
        <Link
          href={moreHref}
          replace
          scroll={false}
          className={`${greyButton} text-link mt-2 w-full shrink-0`}
        >
          Show more activity
        </Link>
      )}
    </>
  );
}
