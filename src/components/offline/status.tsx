"use client";

/** The discreet line of the header, and the message about refused writes. */
import { formatLongDay } from "@/lib/dates";
import { plural } from "@/lib/graph";
import { dismissRefused, useStore } from "./store";

export function SyncStatus() {
  const offline = useStore((s) => s.offline);
  const stuck = useStore((s) => s.stuck);
  const waiting = useStore((s) => s.pending.length);
  // Online, a write on its way is not worth a word.
  const count = waiting && (offline || stuck) ? `${waiting} waiting` : "";

  return (
    <span role="status" className="text-muted ml-auto text-xs">
      {[offline ? "Offline" : "", count].filter(Boolean).join(" · ")}
    </span>
  );
}

export function RefusedNotice() {
  const refused = useStore((s) => s.refused);
  if (refused.length === 0) return null;
  const list = refused
    .map(({ name, day }) => `${name}, ${formatLongDay(day)}`)
    .join("; ");
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 border-b px-4 py-2 text-sm sm:px-6"
    >
      <p className="text-danger">
        {plural(refused.length, "session")} could not be saved: {list}
      </p>
      <button
        type="button"
        onClick={dismissRefused}
        className="text-link h-11 shrink-0 cursor-pointer px-2 sm:h-8"
      >
        Dismiss
      </button>
    </div>
  );
}
