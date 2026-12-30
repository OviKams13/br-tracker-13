"use client";

/**
 * The editable list of sessions, shared by the new phase form and the editor.
 * It only changes its draft: nothing is sent from here.
 */
import { type ReactNode, useState } from "react";
import { greyButton, primaryButton, textField } from "@/components/buttons";
import { CloseIcon, DownIcon, UpIcon } from "@/components/icons";
import { MAX_NAME_LENGTH, MAX_SESSIONS } from "@/lib/phase-rules";

export type DraftItem = {
  /** Stable key in the list */
  key: string;
  /** Absent for an added session */
  id?: string;
  name: string;
  color: number;
  replaced?: boolean;
};

let lastKey = 0;
export const newKey = () => `new-${(lastKey += 1)}`;

const iconButton =
  "text-muted flex size-11 cursor-pointer items-center justify-center rounded-md disabled:cursor-default disabled:opacity-30 sm:size-8";

type Props = {
  items: DraftItem[];
  onChange: (items: DraftItem[]) => void;
  /** The colour of an added session */
  nextColor: (items: DraftItem[]) => number;
  /** Shows "Replace with…" on the existing sessions */
  replaceNote?: (item: DraftItem) => string;
  /** The line under a session */
  note?: (item: DraftItem) => ReactNode;
};

export function SessionList({
  items,
  onChange,
  nextColor,
  replaceNote,
  note,
}: Props) {
  const [replacing, setReplacing] = useState<{ key: string; name: string }>();

  const update = (key: string, patch: Partial<DraftItem>) =>
    onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const move = (index: number, step: -1 | 1) => {
    const next = [...items];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };

  const replace = (key: string) => {
    const name = replacing?.name.trim();
    if (!name) return;
    update(key, { name, replaced: true });
    setReplacing(undefined);
  };

  return (
    <ul>
      {items.map((item, index) => {
        const label = item.name || "new session";
        const line = note?.(item);
        return (
          <li key={item.key} className="border-b px-3 py-2 sm:px-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-nowrap">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: `var(--color-session-${item.color})`,
                }}
              />
              <input
                aria-label={`Session ${index + 1}`}
                value={item.name}
                maxLength={MAX_NAME_LENGTH}
                required
                placeholder="Session name"
                autoFocus={item.id === undefined && item.name === ""}
                onChange={(e) => update(item.key, { name: e.target.value })}
                className={`${textField} flex-1`}
              />
              <div className="flex w-full items-center pl-4 sm:w-auto sm:pl-0">
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${label} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <UpIcon />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${label} down`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <DownIcon />
                </button>
                {replaceNote && item.id !== undefined && (
                  <button
                    type="button"
                    className="text-link ml-auto h-11 cursor-pointer px-2 text-sm sm:ml-0 sm:h-8"
                    onClick={() => setReplacing({ key: item.key, name: "" })}
                  >
                    Replace with…
                  </button>
                )}
                <button
                  type="button"
                  className={`${iconButton} ${
                    replaceNote && item.id !== undefined ? "" : "ml-auto"
                  }`}
                  aria-label={`Remove ${label}`}
                  disabled={items.length === 1}
                  onClick={() =>
                    onChange(items.filter((i) => i.key !== item.key))
                  }
                >
                  <CloseIcon />
                </button>
              </div>
            </div>

            {line && <p className="text-muted mt-1 pl-5 text-xs">{line}</p>}

            {replaceNote && replacing?.key === item.key && (
              <div className="bg-surface mt-2 rounded-md border p-3">
                <label className="block text-sm font-semibold">
                  Replace {item.name} with
                  <span className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      autoFocus
                      value={replacing.name}
                      maxLength={MAX_NAME_LENGTH}
                      onChange={(e) =>
                        setReplacing({ key: item.key, name: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          replace(item.key);
                        }
                      }}
                      className={`${textField} font-normal`}
                    />
                    <span className="flex gap-2">
                      <button
                        type="button"
                        className={greyButton}
                        onClick={() => setReplacing(undefined)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={primaryButton}
                        disabled={!replacing.name.trim()}
                        onClick={() => replace(item.key)}
                      >
                        Replace
                      </button>
                    </span>
                  </span>
                </label>
                <p className="text-muted mt-2 text-xs">{replaceNote(item)}</p>
              </div>
            )}
          </li>
        );
      })}
      <li className="px-3 sm:px-4">
        <button
          type="button"
          className="text-link h-11 cursor-pointer text-sm disabled:cursor-default disabled:opacity-40"
          disabled={items.length >= MAX_SESSIONS}
          onClick={() =>
            onChange([
              ...items,
              { key: newKey(), name: "", color: nextColor(items) },
            ])
          }
        >
          + Add session
        </button>
      </li>
    </ul>
  );
}
