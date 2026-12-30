"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { createPhaseAction } from "@/app/(app)/phases/actions";
import { greyButton, primaryButton, textField } from "@/components/buttons";
import { MAX_NAME_LENGTH } from "@/lib/phase-rules";
import { runAction } from "./run-action";
import { type DraftItem, SessionList } from "./session-list";

type Props = {
  defaultStart: string;
  previous: { name: string; open: boolean; sessions: string[] } | null;
};

/** The colour of a new phase follows the order of its list. */
const inOrder = (items: DraftItem[]) =>
  items.map((item, color) => ({ ...item, color }));

const fromNames = (names: string[]) =>
  names.map((name, color) => ({ key: `start-${color}`, name, color }));

export function NewPhaseForm({ defaultStart, previous }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(defaultStart);
  const [reuse, setReuse] = useState(previous !== null);
  const [items, setItems] = useState<DraftItem[]>(() =>
    fromNames(previous ? previous.sessions : [""]),
  );
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await runAction(() =>
        createPhaseAction({
          name,
          startDate,
          sessions: items.map((i) => i.name),
        }),
      );
      setError(result.error);
      if (!result.error) router.push("/phases");
    });
  };

  return (
    <form onSubmit={submit}>
      {previous?.open && (
        <p className="text-muted mt-1 text-sm">
          Starting a new phase ends {previous.name}. Past days will not change.
        </p>
      )}
      <div className="mt-4 flex flex-col gap-4 border-t pt-4 sm:flex-row">
        <label className="flex flex-1 flex-col gap-1 text-sm font-semibold">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={MAX_NAME_LENGTH}
            placeholder="Phase name"
            className={`${textField} font-normal`}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold sm:w-48">
          Start date
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
            className={`${textField} font-normal`}
          />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Sessions</h2>
        {previous && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-0">
            <input
              type="checkbox"
              checked={reuse}
              onChange={(e) => {
                setReuse(e.target.checked);
                setItems(
                  fromNames(e.target.checked ? previous.sessions : [""]),
                );
              }}
              className="accent-accent size-4"
            />
            Reuse sessions from {previous.name}
          </label>
        )}
      </div>
      <div className="mt-2 rounded-md border">
        <SessionList
          items={items}
          onChange={(next) => setItems(inOrder(next))}
          nextColor={(current) => current.length}
        />
      </div>

      <p role="alert" className="text-danger mt-3 min-h-5 text-sm">
        {error}
      </p>
      <div className="flex justify-end gap-2">
        <Link href="/phases" className={greyButton}>
          Cancel
        </Link>
        <button type="submit" disabled={pending} className={primaryButton}>
          Create phase
        </button>
      </div>
    </form>
  );
}
