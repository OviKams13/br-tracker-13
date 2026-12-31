/**
 * The connection, the queue and the copy of the data, shared by every screen.
 *
 * A write is saved on the device before it is sent, and leaves only after the
 * server has answered for it. One sender at a time, across tabs.
 */
import { useSyncExternalStore } from "react";
import type { AppData } from "@/lib/app-data";
import { addDays } from "@/lib/dates";
import {
  addToQueue,
  type QueueItem,
  readQueue,
  readState,
  type Refused,
  removeFromQueue,
  updateInQueue,
  writeState,
} from "@/lib/local-db";
import { type Applied, applyOperations, type SendAnswer } from "@/lib/queue";

/** A request that is older than this is not "at the click" any more. */
const LIVE_MS = 30_000;
const SEND_TIMEOUT_MS = 30_000;
const PING_TIMEOUT_MS = 8_000;

export type Store = {
  offline: boolean;
  /** The server answered, but did not save: not the same as offline */
  stuck: boolean;
  pending: QueueItem[];
  /** Saved, but maybe not yet in the page on screen */
  confirmed: (Applied & { offline: boolean })[];
  refused: Refused[];
  data: AppData | null;
  /** The device copy has been read */
  ready: boolean;
};

const initial: Store = {
  offline: false,
  stuck: false,
  pending: [],
  confirmed: [],
  refused: [],
  data: null,
  ready: false,
};

let state = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<Store>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useStore<T>(select: (store: Store) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(initial),
  );
}

export const useOffline = () => useStore((s) => s.offline);

/** Other tabs read the queue again. */
let channel: BroadcastChannel | undefined;
/** Reads the page again after writes were saved. */
let onSaved = () => {};

async function readDevice() {
  const [pending, data, refused] = await Promise.all([
    readQueue(),
    readState("data"),
    readState("refused"),
  ]);
  set({
    pending,
    data: data ?? null,
    refused: refused ?? [],
    ready: true,
  });
}

async function save(data: AppData) {
  set({ data });
  await writeState("data", data);
}

async function refuse(item: QueueItem) {
  const refused = [
    ...((await readState("refused")) ?? []),
    { name: item.name, day: item.op.day },
  ];
  await writeState("refused", refused);
  set({ refused });
}

export function dismissRefused() {
  set({ refused: [] });
  void writeState("refused", []);
}

/** The server saved it: keep it in the copy, then drop it from the queue. */
async function confirm(item: QueueItem, answer: SendAnswer) {
  if ("refused" in answer) return refuse(item);
  const { day, doneAt } = answer.saved;
  const { op } = item;
  const applied = {
    ...op,
    // "Yesterday" answers with the day it moved to.
    day: op.type === "yesterday" ? addDays(day, 1) : day,
    doneAt: op.type === "check" ? doneAt : op.doneAt,
    offline: item.offline,
  };
  const data = await readState("data");
  if (data) await save(applyOperations(data, [applied]));
  set({ confirmed: [...state.confirmed, applied] });
}

/** Sends the queue in the order of the clicks. Stops at the first failure. */
async function drain() {
  let saved = false;
  for (;;) {
    const [item] = await readQueue();
    if (!item) break;
    const live =
      !item.offline && !item.attempted && Date.now() - item.clickedAt < LIVE_MS;
    // Written before the request: whatever happens next, it is not live again.
    if (!item.attempted) await updateInQueue({ ...item, attempted: true });

    let response: Response;
    let answer: SendAnswer | null = null;
    try {
      response = await fetch("/api/checks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: item.op, live }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (response.ok) answer = (await response.json()) as SendAnswer;
    } catch {
      // No answer to this one. "Offline" only if nothing answers: a slow or
      // failing server is not the same.
      if ((await reachable()) === false) set({ offline: true });
      else set({ stuck: true });
      break;
    }
    // The cookie has expired: the queue waits for the code.
    if (response.status === 401) {
      // A full load: the signed-in pages must start again after the code.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/access");
      return;
    }
    // Not valid: sending it again would not help.
    if (response.status === 400) await refuse(item);
    else if (!answer) {
      set({ stuck: true });
      break;
    } else await confirm(item, answer);

    await removeFromQueue(item.seq!);
    saved = true;
    set({ stuck: false, pending: await readQueue() });
  }
  set({ pending: await readQueue() });
  channel?.postMessage("queue");
  if (saved) onSaved();
}

let chain: Promise<unknown> = Promise.resolve();

export function flush(): Promise<unknown> {
  const locked = () =>
    navigator.locks ? navigator.locks.request("br-queue", drain) : drain();
  chain = chain.then(locked).catch(() => set({ stuck: true }));
  return chain;
}

export async function click(item: Omit<QueueItem, "seq" | "attempted">) {
  const full = { ...item, offline: state.offline, attempted: false };
  // On screen at once, then on the device, then on its way.
  set({ pending: [...state.pending, full] });
  await addToQueue(full);
  channel?.postMessage("queue");
  if (!state.offline) await flush();
}

async function reachable(): Promise<boolean | null> {
  if (!navigator.onLine) return false;
  try {
    await fetch("/api/ping", {
      cache: "no-store",
      signal: AbortSignal.timeout(PING_TIMEOUT_MS),
    });
    return true;
  } catch (error) {
    // Slow: keep what was known.
    return error instanceof DOMException && error.name === "TimeoutError"
      ? null
      : false;
  }
}

/** Sends what waits, and only then says "online" again. */
export async function reconnect() {
  const answer = await reachable();
  if (answer === null) return;
  if (!answer) return set({ offline: true });
  await flush();
  // `flush` sets `offline` again if the connection dropped meanwhile.
  const [item] = await readQueue();
  if (!item || state.stuck) set({ offline: false });
}

export async function refreshCopy() {
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (response.ok) await save((await response.json()) as AppData);
  } catch {
    // The copy of before stays.
  }
}

/** The server has just sent a page: it holds everything confirmed so far. */
export function serverRendered() {
  set({ offline: false, confirmed: [] });
  void refreshCopy();
}

export function start(saved: () => void) {
  onSaved = saved;
  channel = new BroadcastChannel("br-queue");
  channel.onmessage = () => {
    void readDevice();
  };
  void readDevice().then(reconnect);

  const lost = () => set({ offline: true });
  const back = () => {
    if (document.visibilityState === "visible") void reconnect();
  };
  const timer = setInterval(() => {
    if (state.offline || state.pending.length) void reconnect();
  }, 10_000);
  window.addEventListener("offline", lost);
  window.addEventListener("online", back);
  document.addEventListener("visibilitychange", back);
  return () => {
    clearInterval(timer);
    channel?.close();
    window.removeEventListener("offline", lost);
    window.removeEventListener("online", back);
    document.removeEventListener("visibilitychange", back);
  };
}
