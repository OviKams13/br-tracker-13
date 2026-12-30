"use client";

/**
 * The checks of today, shared by the Today card and the graph: a click changes
 * both at once, and both go back if the server refuses.
 */
import {
  createContext,
  type ReactNode,
  use,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import {
  checkSessionAction,
  countForYesterdayAction,
  uncheckSessionAction,
} from "@/app/(app)/actions";
import { runAction } from "@/components/phases/run-action";
import type { TodaySession } from "@/services/completions";

const ACTIONS = {
  check: checkSessionAction,
  uncheck: uncheckSessionAction,
  yesterday: countForYesterdayAction,
};

type Change = { id: string; type: keyof typeof ACTIONS };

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

export function TodayProvider({
  sessions,
  children,
}: {
  sessions: TodaySession[];
  children: ReactNode;
}) {
  // Goes back to what the server says when the action ends, failed or not.
  const [rows, patch] = useOptimistic(sessions, (list, { id, type }: Change) =>
    list.map((s) =>
      s.id === id
        ? {
            ...s,
            checked: type === "check",
            doneAt: null,
            canCountForYesterday: false,
          }
        : s,
    ),
  );
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  const send = (change: Change) => {
    // Outside the transition, or the old message stays until the action ends.
    setError(undefined);
    startTransition(async () => {
      patch(change);
      const result = await runAction(() => ACTIONS[change.type](change.id));
      startTransition(() => setError(result.error));
    });
  };

  return <TodayContext value={{ rows, error, send }}>{children}</TodayContext>;
}
