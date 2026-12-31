"use client";

/**
 * The checks of today, shared by the Today card and the graph: a click changes
 * both at once. It waits in the queue of the device until the server answers.
 */
import { createContext, type ReactNode, use } from "react";
import { click, type Store, useStore } from "@/components/offline/store";
import { localNow, resolveTimeZone } from "@/lib/dates";
import type { TodaySession } from "@/lib/views";

export type Change = { id: string; type: "check" | "uncheck" | "yesterday" };

type State = {
  /** Empty when no phase holds today */
  rows: TodaySession[];
  error?: string;
  send: (change: Change) => void;
};

const TodayContext = createContext<State | null>(null);

export function useToday(): State {
  const state = use(TodayContext);
  if (!state) throw new Error("useToday needs a TodayProvider");
  return state;
}

/** The rows of the page, with what the page does not know yet. */
function withWrites(
  rows: TodaySession[],
  today: string,
  { confirmed, pending, offline, stuck }: WriteState,
): TodaySession[] {
  const writes = [
    ...confirmed.map((w) => ({ ...w, time: w.doneAt })),
    // A time is shown before the server's answer only if it is the device's.
    ...pending.map(({ op, offline: later }) => ({
      ...op,
      offline: later,
      time: later || offline || stuck ? op.doneAt : null,
    })),
  ];
  return rows.map((row) =>
    writes.reduce((current, write) => {
      if (write.sessionId !== current.id) return current;
      // Sent at the click, the server decides the day: the device's is not read.
      if (write.offline && write.day !== today) return current;
      const checked = write.type === "check";
      if (checked === current.checked) return current;
      return {
        ...current,
        checked,
        doneAt: checked ? write.time : null,
        canCountForYesterday: false,
      };
    }, row),
  );
}

type WriteState = Pick<Store, "confirmed" | "pending" | "offline" | "stuck">;

export function TodayProvider({
  today,
  sessions,
  children,
}: {
  today: string;
  sessions: TodaySession[];
  children: ReactNode;
}) {
  const confirmed = useStore((s) => s.confirmed);
  const pending = useStore((s) => s.pending);
  const offline = useStore((s) => s.offline);
  const stuck = useStore((s) => s.stuck);
  const rows = withWrites(sessions, today, {
    confirmed,
    pending,
    offline,
    stuck,
  });

  const send = ({ id, type }: Change) => {
    const row = rows.find((s) => s.id === id);
    if (!row) return;
    const zone = resolveTimeZone(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    const now = localNow(zone);
    // Moved to yesterday, a check keeps its day and time of now.
    const doneAt = type === "yesterday" ? row.doneAt : now.dateTime;
    const day = type === "yesterday" && doneAt ? doneAt.slice(0, 10) : now.day;
    void click({
      op: {
        id: crypto.randomUUID(),
        type,
        sessionId: id,
        day,
        doneAt: type === "uncheck" ? null : doneAt,
        zone,
      },
      name: row.name,
      clickedAt: Date.now(),
      offline,
    });
  };

  const error = stuck
    ? "Not saved yet: the server did not answer. It will be sent again."
    : undefined;

  return <TodayContext value={{ rows, error, send }}>{children}</TodayContext>;
}
