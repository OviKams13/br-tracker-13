"use client";

/** The checklist of today. A click shows at once; the server confirms after. */
import { useOptimistic, useState, useTransition } from "react";
import {
  checkSessionAction,
  countForYesterdayAction,
  uncheckSessionAction,
} from "@/app/(app)/actions";
import { runAction } from "@/components/phases/run-action";
import { formatTime, formatWeekdayDay } from "@/lib/dates";
import { level } from "@/lib/levels";
import type { TodaySession } from "@/services/completions";

type Props = {
  today: string;
  phaseName: string;
  sessions: TodaySession[];
};

type Patch = { id: string; checked: boolean };

export function TodayCard({ today, phaseName, sessions }: Props) {
  // Goes back to what the server says when the action ends, failed or not.
  const [rows, patch] = useOptimistic(
    sessions,
    (list, { id, checked }: Patch) =>
      list.map((s) =>
        s.id === id
          ? { ...s, checked, doneAt: null, canCountForYesterday: false }
          : s,
      ),
  );
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  const send = (
    change: Patch,
    action: (id: string) => Promise<{ error?: string }>,
  ) => {
    // Outside the transition, or the old message stays until the action ends.
    setError(undefined);
    startTransition(async () => {
      patch(change);
      const result = await runAction(() => action(change.id));
      startTransition(() => setError(result.error));
    });
  };

  const done = rows.filter((s) => s.checked).length;
  const total = rows.length;
  const full = total > 0 && done === total;
  const green = level(done, total);

  return (
    <section
      aria-labelledby="today-title"
      className={`rounded-md border ${full ? "border-primary" : ""}`}
    >
      <div className="bg-surface flex flex-col gap-2 rounded-t-md border-b px-4 py-3 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <h2 id="today-title" className="font-semibold">
          Today
          <span className="text-muted ml-3 font-normal">
            {formatWeekdayDay(today)}
          </span>
        </h2>
        <p className="flex items-center gap-2">
          <span className="text-muted">{phaseName}</span>
          <span
            aria-hidden="true"
            className="size-3.5 rounded-[3px] border border-white/5"
            style={{
              backgroundColor: green
                ? `var(--color-level-${green})`
                : "var(--color-page)",
            }}
          />
          <span
            aria-live="polite"
            className={`font-semibold ${full ? "text-level-7" : ""}`}
          >
            {done} of {total} {total === 1 ? "session" : "sessions"}
          </span>
        </p>
      </div>

      <ul className="divide-y">
        {rows.map((session) => {
          const box = `session-${session.id}`;
          return (
            <li
              key={session.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center sm:grid-cols-[minmax(0,1fr)_auto_auto]"
            >
              <label
                htmlFor={box}
                className="col-start-1 row-start-1 flex min-h-12 cursor-pointer items-center gap-3 self-stretch py-2 pl-4"
              >
                <span className="relative flex size-4 shrink-0">
                  <input
                    id={box}
                    type="checkbox"
                    checked={session.checked}
                    onChange={(e) =>
                      send(
                        { id: session.id, checked: e.target.checked },
                        e.target.checked
                          ? checkSessionAction
                          : uncheckSessionAction,
                      )
                    }
                    className="peer bg-button checked:border-accent checked:bg-accent focus-visible:outline-accent size-4 cursor-pointer appearance-none rounded-[3px] border focus-visible:outline-2 focus-visible:outline-offset-2"
                  />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none absolute inset-0 hidden peer-checked:block"
                  >
                    <path d="m3.5 8.5 3 3 6-7" />
                  </svg>
                </span>
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: `var(--color-session-${session.color})`,
                  }}
                />
                <span className="min-w-0 text-sm break-words">
                  {session.name}
                </span>
              </label>

              <label
                htmlFor={box}
                className="text-muted col-start-2 row-start-1 flex cursor-pointer items-center justify-end self-stretch pr-4 pl-3 text-xs tabular-nums sm:col-start-3"
              >
                {session.doneAt && formatTime(session.doneAt)}
              </label>

              {session.canCountForYesterday && (
                <button
                  type="button"
                  className="text-link col-span-2 row-start-2 flex min-h-11 cursor-pointer items-start justify-self-start pl-11 text-xs sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:min-h-8 sm:items-center sm:pl-3"
                  onClick={() =>
                    send(
                      { id: session.id, checked: false },
                      countForYesterdayAction,
                    )
                  }
                >
                  Count for yesterday instead
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p
        role="alert"
        className="text-danger border-t px-4 py-2 text-sm empty:hidden"
      >
        {error}
      </p>
    </section>
  );
}
