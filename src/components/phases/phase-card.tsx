"use client";

/** The current or planned app phase: its list, its editor, end and cancel. */
import { type FormEvent, useId, useRef, useState, useTransition } from "react";
import {
  cancelPhaseAction,
  endPhaseAction,
  savePhaseAction,
} from "@/app/(app)/phases/actions";
import {
  dangerButton,
  greyButton,
  primaryButton,
  textField,
} from "@/components/buttons";
import { NeedsInternet } from "@/components/offline/needs-internet";
import { useOffline } from "@/components/offline/store";
import { formatLongDay, formatMonthDay } from "@/lib/dates";
import { effectiveDay, MAX_NAME_LENGTH, startMessage } from "@/lib/phase-rules";
import type { ActivePhase } from "@/lib/views";
import { runAction } from "./run-action";
import { type DraftItem, SessionList } from "./session-list";
import { SessionNames } from "./session-names";

type Props = { phase: ActivePhase; today: string };

type Draft = {
  name: string;
  startDate: string;
  items: DraftItem[];
  /** The list the draft was made from */
  base: ActivePhase["open"];
};

export function PhaseCard({ phase, today }: Props) {
  const planned = phase.startDate > today;
  const editable = phase.endDate === null || phase.endDate > today;
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const offline = useOffline();
  const dialog = useRef<HTMLDialogElement>(null);
  // The current and the planned phase each have a dialog.
  const titleId = useId();

  const send = (
    action: () => Promise<{ error?: string }>,
    done?: () => void,
  ) => {
    startTransition(async () => {
      const result = await runAction(action);
      // Part of the same transition as the new data of the page: the editor
      // closes when the saved list is there, not before.
      startTransition(() => {
        setError(result.error);
        if (!result.error) done?.();
      });
    });
  };

  const edit = () => {
    setError(undefined);
    setDraft({
      name: phase.name,
      startDate: phase.startDate,
      items: phase.open.map(({ id, name, color }) => ({
        key: id,
        id,
        name,
        color,
      })),
      base: phase.open,
    });
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    send(
      () =>
        savePhaseAction({
          phaseId: phase.id,
          name: draft.name,
          startDate: draft.startDate,
          sessions: draft.items.map(({ id, name, color, replaced }) => ({
            id,
            name,
            color,
            replaced,
          })),
          base: draft.base.map(({ id, name, color }) => ({ id, name, color })),
        }),
      () => setDraft(undefined),
    );
  };

  /** When a change of this item would take effect, in words. */
  const startOf = (item: DraftItem, start: string) => {
    const row = draft?.base.find((r) => r.id === item.id);
    const checked = row?.checkedToday ?? false;
    let day = effectiveDay(today, start, checked);
    // A session that has not started yet cannot change before it does.
    if (row && start <= today && row.activeFrom > day) day = row.activeFrom;
    return startMessage(day, today, checked);
  };

  const note = (item: DraftItem) => {
    if (!draft) return null;
    const row = draft.base.find((r) => r.id === item.id);
    if (!row || row.name !== item.name.trim()) {
      return `${startOf(item, draft.startDate)}. Past days will not change.`;
    }
    // Saved earlier, waiting for its day.
    return !planned && row.activeFrom > today
      ? startMessage(row.activeFrom, today, false)
      : null;
  };

  /** Removed in the draft, but checked today: they leave at midnight. */
  const leaving = draft
    ? draft.base.filter(
        (row) => row.checkedToday && !draft.items.some((i) => i.id === row.id),
      )
    : [];

  const subtitle = planned
    ? [`Starts ${formatLongDay(phase.startDate)}`]
    : [
        `Started ${formatLongDay(phase.startDate)}`,
        `Day ${phase.dayNumber}`,
        `${phase.completed} ${phase.completed === 1 ? "session" : "sessions"} completed`,
      ];
  if (phase.endDate === today) subtitle.push("Ends today");
  else if (phase.endDate) {
    subtitle.push(`Ends ${formatMonthDay(phase.endDate)}`);
  }

  return (
    <form onSubmit={save}>
      <section className="rounded-md border">
        <div className="bg-surface flex flex-wrap items-center justify-between gap-3 rounded-t-md border-b p-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              {phase.name}
              <span className="text-level-7 border-level-7 rounded-full border px-2 text-xs leading-5 font-semibold">
                {planned
                  ? `Starts ${formatMonthDay(phase.startDate)}`
                  : "Current"}
              </span>
            </h2>
            <p className="text-muted text-sm">{subtitle.join(" · ")}</p>
          </div>
          {!draft && editable && (
            <div className="flex flex-wrap items-center gap-2">
              <NeedsInternet />
              <button
                type="button"
                className={greyButton}
                disabled={offline}
                onClick={edit}
              >
                Edit sessions
              </button>
              <button
                type="button"
                className={dangerButton}
                disabled={pending || offline}
                onClick={() => dialog.current?.showModal()}
              >
                {planned ? "Cancel phase" : "End phase"}
              </button>
            </div>
          )}
        </div>

        {draft ? (
          <>
            <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:px-4">
              <label className="flex flex-1 flex-col gap-1 text-sm font-semibold">
                Phase name
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  required
                  maxLength={MAX_NAME_LENGTH}
                  className={`${textField} font-normal`}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold sm:w-48">
                Start date
                <input
                  type="date"
                  value={draft.startDate}
                  onChange={(e) =>
                    setDraft({ ...draft, startDate: e.target.value })
                  }
                  required
                  max={phase.startDate}
                  className={`${textField} font-normal`}
                />
              </label>
            </div>
            <SessionList
              items={draft.items}
              onChange={(items) => setDraft({ ...draft, items })}
              replaceNote={(item) =>
                `${startOf(item, draft.startDate)}. Past days will not change.`
              }
              note={note}
            />
            <ul aria-live="polite">
              {leaving.map((row) => (
                <li
                  key={row.id}
                  className="text-muted border-t px-3 py-2 text-xs sm:px-4"
                >
                  {row.name} stays in the list until midnight, because it is
                  already checked today.
                </li>
              ))}
            </ul>
          </>
        ) : (
          <SessionNames sessions={phase.list} />
        )}
      </section>

      {draft && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted text-sm">Past days will not change.</p>
          <div className="flex items-center gap-2">
            <NeedsInternet />
            <button
              type="button"
              className={greyButton}
              onClick={() => {
                setDraft(undefined);
                setError(undefined);
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || offline}
              className={primaryButton}
            >
              Save changes
            </button>
          </div>
        </div>
      )}
      <p role="alert" className="text-danger mt-2 text-sm empty:mt-0">
        {error}
      </p>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="bg-surface text-text m-auto w-[min(24rem,calc(100%-2rem))] rounded-md border p-4 backdrop:bg-black/60"
      >
        <h3 id={titleId} className="font-semibold">
          {planned ? "Cancel" : "End"} {phase.name}?
        </h3>
        <p className="text-muted mt-2 text-sm">
          {planned
            ? "This planned phase and its sessions are deleted. If planning it closed the current phase, that one is open again."
            : "Today is its last day. Today’s list can still be used until midnight. Past days will not change."}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className={greyButton}
            onClick={() => dialog.current?.close()}
          >
            {planned ? "Keep phase" : "Cancel"}
          </button>
          <button
            type="button"
            className={dangerButton}
            disabled={pending || offline}
            onClick={() => {
              dialog.current?.close();
              send(() =>
                planned
                  ? cancelPhaseAction(phase.id)
                  : endPhaseAction(phase.id),
              );
            }}
          >
            {planned ? "Cancel phase" : "End phase"}
          </button>
        </div>
      </dialog>
    </form>
  );
}
