"use client";

/**
 * One day opened from the graph: in the activity panel on a PC, in a sheet from
 * the bottom on a phone. "Edit day" works on a draft until "Save".
 */
import { sessionColor } from "@/lib/session-colors";
import Link from "@/components/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveDayAction } from "@/app/(app)/actions";
import { greyButton, primaryButton, textField } from "@/components/buttons";
import { runAction } from "@/components/phases/run-action";
import { NeedsInternet } from "@/components/offline/needs-internet";
import { useOffline } from "@/components/offline/store";
import { useNavigate } from "@/components/offline/use-navigate";
import { levelColor } from "@/components/graph/squares";
import { formatLongDay, parseTime } from "@/lib/dates";
import type { DayEditInput } from "@/lib/day-input";
import { plural } from "@/lib/graph";
import { level } from "@/lib/levels";
import type { DayDetail, DaySession } from "@/lib/views";
import { closeDay } from "./day-history";

function Dot({ color }: { color: number }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: sessionColor(color).hex }}
    />
  );
}

export function DayPanel({
  detail,
  closeHref,
}: {
  detail: DayDetail;
  closeHref: string;
}) {
  const { day, phaseName, sessions } = detail;
  /** What the edit started from, and what it has become; null = not editing */
  const [edit, setEdit] = useState<{
    from: DaySession[];
    rows: DaySession[];
  } | null>(null);
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const title = useRef<HTMLHeadingElement>(null);
  const router = useNavigate();
  const offline = useOffline();

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  const close = () => closeDay(router, closeHref);
  const leave = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    close();
  };

  const rows = edit?.rows ?? sessions;
  const done = rows.filter((s) => s.checked).length;

  const stop = () => {
    setEdit(null);
    setError(undefined);
  };

  const change = (id: string, patch: Partial<DaySession>) =>
    setEdit(
      (current) =>
        current && {
          ...current,
          rows: current.rows.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        },
    );

  const save = () => {
    if (!edit) return;
    const changes: DayEditInput["changes"] = [];
    for (const row of edit.rows) {
      const before = edit.from.find((s) => s.id === row.id)!;
      const time = row.checked ? parseTime(row.time) : "";
      if (time === null) {
        setError(`${row.name}: write the time as HH:MM, or leave it empty.`);
        return;
      }
      const same =
        row.checked === before.checked &&
        (!row.checked || time === before.time);
      if (!same) {
        changes.push({ sessionId: row.id, checked: row.checked, time });
      }
    }
    setError(undefined);
    startSaving(async () => {
      const result = await runAction(() => saveDayAction({ day, changes }));
      startSaving(() => {
        if (result.error) setError(result.error);
        else setEdit(null);
      });
    });
  };

  return (
    <>
      {/* The dimmed page behind the sheet of a phone */}
      <Link
        href={closeHref}
        replace
        scroll={false}
        onNavigate={leave}
        aria-hidden="true"
        tabIndex={-1}
        className="fixed inset-0 z-30 bg-black/60 lg:hidden"
      />
      <section
        aria-labelledby="day-title"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || saving) return;
          if (edit) stop();
          else close();
        }}
        className="bg-surface lg:bg-page fixed inset-x-0 bottom-0 z-40 flex max-h-[80dvh] flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-2xl border-t p-4 lg:static lg:z-auto lg:max-h-none lg:min-h-0 lg:flex-1 lg:rounded-none lg:border-0 lg:p-0.5"
      >
        <span
          aria-hidden="true"
          className="bg-border mx-auto h-1 w-10 shrink-0 rounded-full lg:hidden"
        />
        <div className="lg:bg-page flex shrink-0 flex-col gap-3 lg:sticky lg:top-0 lg:z-10">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h3
                id="day-title"
                ref={title}
                tabIndex={-1}
                className="text-lg font-semibold outline-none lg:text-base"
              >
                {formatLongDay(day)}
              </h3>
              <p className="text-muted flex items-center gap-2 text-sm">
                {phaseName === null ? (
                  "No phase that day"
                ) : (
                  <>
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-[3px] border border-white/5"
                      style={{
                        backgroundColor: levelColor(level(done, rows.length)),
                      }}
                    />
                    {done} of {plural(rows.length, "session")} in {phaseName}
                  </>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {edit ? (
                <>
                  <button
                    type="button"
                    className={greyButton}
                    disabled={saving}
                    onClick={stop}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={primaryButton}
                    disabled={saving || offline}
                    onClick={save}
                  >
                    {saving ? "Saving…" : "Save"}
                  </button>
                </>
              ) : (
                <>
                  {phaseName !== null && <NeedsInternet />}
                  {phaseName !== null && (
                    <button
                      type="button"
                      className={greyButton}
                      disabled={offline}
                      onClick={() =>
                        setEdit({ from: sessions, rows: sessions })
                      }
                    >
                      Edit day
                    </button>
                  )}
                  <Link
                    href={closeHref}
                    replace
                    scroll={false}
                    onNavigate={leave}
                    className="text-link flex h-11 items-center px-3 text-sm sm:h-8"
                  >
                    Close
                  </Link>
                </>
              )}
            </div>
          </div>

          <p role="alert" className="text-danger text-sm empty:hidden">
            {error}
          </p>
        </div>

        {rows.length > 0 && (
          <ul className="shrink-0 divide-y rounded-md border">
            {rows.map((session) => (
              <li
                key={session.id}
                className="flex min-h-11 items-center gap-3 px-3 text-sm lg:min-h-9"
              >
                {edit ? (
                  <>
                    <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 lg:min-h-9">
                      <input
                        type="checkbox"
                        checked={session.checked}
                        disabled={saving}
                        onChange={(e) =>
                          change(session.id, { checked: e.target.checked })
                        }
                        className="accent-accent size-4 shrink-0 cursor-pointer"
                      />
                      <Dot color={session.color} />
                      <span className="min-w-0 break-words">
                        {session.name}
                      </span>
                    </label>
                    {session.checked && (
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        placeholder="HH:MM"
                        aria-label={`Time of ${session.name}`}
                        value={session.time}
                        disabled={saving}
                        onChange={(e) =>
                          change(session.id, { time: e.target.value })
                        }
                        className={`${textField} !w-20 shrink-0 text-center tabular-nums`}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <Dot color={session.color} />
                    <span
                      className={`min-w-0 flex-1 break-words ${session.checked ? "" : "text-muted"}`}
                    >
                      {session.name}
                    </span>
                    <span className="text-muted text-xs tabular-nums">
                      {session.checked ? session.time || "—" : "Not done"}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
