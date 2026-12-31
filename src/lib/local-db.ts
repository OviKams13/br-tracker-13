/**
 * What the device keeps (IndexedDB): the copy of the data, the queue of writes
 * and the refused ones. It outlives the app, a new version and the access cookie.
 */
import type { AppData } from "./app-data";
import type { Operation } from "./queue";

export type QueueItem = {
  /** Given by IndexedDB: the order of the clicks */
  seq?: number;
  op: Operation;
  /** The session, for the message if the server refuses */
  name: string;
  /** `Date.now()` at the click: only to measure the time elapsed */
  clickedAt: number;
  /** Clicked without internet: day and time are the device's (D-16) */
  offline: boolean;
  /** A request was started: its answer may have been lost */
  attempted: boolean;
};

export type Refused = { name: string; day: string };

type State = { data: AppData; refused: Refused[] };

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("br-tracker", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("queue", {
        keyPath: "seq",
        autoIncrement: true,
      });
      request.result.createObjectStore("state");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = undefined;
      reject(request.error);
    };
  });
  return opening;
}

/** One request, done when its transaction is written. */
async function run<T>(
  store: "queue" | "state",
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = work(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const readQueue = () =>
  run<QueueItem[]>("queue", "readonly", (s) => s.getAll());
export const addToQueue = (item: QueueItem) =>
  run("queue", "readwrite", (s) => s.add(item));
export const updateInQueue = (item: QueueItem) =>
  run("queue", "readwrite", (s) => s.put(item));
export const removeFromQueue = (seq: number) =>
  run("queue", "readwrite", (s) => s.delete(seq));

export const readState = <K extends keyof State>(key: K) =>
  run<State[K] | undefined>("state", "readonly", (s) => s.get(key));
export const writeState = <K extends keyof State>(key: K, value: State[K]) =>
  run("state", "readwrite", (s) => s.put(value, key));
