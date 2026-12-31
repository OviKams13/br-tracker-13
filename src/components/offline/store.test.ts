import { beforeEach, describe, expect, it, vi } from "vitest";
import type { QueueItem } from "@/lib/local-db";
import { click, flush } from "./store";

/** The device storage, in memory: it outlives a "closed app". */
const device = vi.hoisted(() => ({
  queue: [] as QueueItem[],
  state: new Map<string, unknown>(),
  seq: 0,
}));

vi.mock("@/lib/local-db", () => ({
  readQueue: async () => structuredClone(device.queue),
  addToQueue: async (item: QueueItem) => {
    device.queue.push({ ...item, seq: (device.seq += 1) });
  },
  updateInQueue: async (item: QueueItem) => {
    device.queue = device.queue.map((q) => (q.seq === item.seq ? item : q));
  },
  removeFromQueue: async (seq: number) => {
    device.queue = device.queue.filter((q) => q.seq !== seq);
  },
  readState: async (key: string) => device.state.get(key),
  writeState: async (key: string, value: unknown) => {
    device.state.set(key, value);
  },
}));

const sent: { name: string; live: boolean }[] = [];
let server: () => Promise<Response>;
const assign = vi.fn();

const saved = async () =>
  Response.json({
    saved: { day: "2026-12-30", doneAt: "2026-12-30 09:00:00" },
  });
const lost = async (): Promise<Response> => {
  throw new TypeError("Failed to fetch");
};

beforeEach(() => {
  device.queue = [];
  device.state.clear();
  sent.length = 0;
  assign.mockClear();
  server = saved;
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("window", { location: { assign } });
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    sent.push({ name: body.op.id, live: body.live });
    return server();
  });
});

const item = (id: string, offline = false): QueueItem => ({
  op: {
    id,
    type: "check",
    sessionId: id,
    day: "2026-12-30",
    doneAt: "2026-12-30 09:00:00",
    zone: "UTC",
  },
  name: id,
  clickedAt: Date.now(),
  offline,
  attempted: false,
});
const waiting = () => device.queue.map((q) => q.name);

describe("the queue", () => {
  it("sends in the order of the clicks and empties itself", async () => {
    device.queue = [
      { ...item("first", true), seq: 1 },
      { ...item("second", true), seq: 2 },
    ];
    await flush();
    expect(sent).toEqual([
      { name: "first", live: false },
      { name: "second", live: false },
    ]);
    expect(waiting()).toEqual([]);
  });

  it("sends a click at once as live, and never live a second time", async () => {
    server = lost;
    await click(item("a"));
    expect(waiting()).toEqual(["a"]);

    server = saved;
    await flush();
    expect(sent.map((s) => s.live)).toEqual([true, false]);
    expect(waiting()).toEqual([]);
  });

  it("says offline only when nothing answers", async () => {
    device.queue = [{ ...item("a", true), seq: 1 }];
    server = lost;
    await flush();
    expect(waiting()).toEqual(["a"]);
  });

  it("keeps a write the server failed to save", async () => {
    server = async () => new Response("", { status: 500 });
    device.queue = [{ ...item("a", true), seq: 1 }];
    await flush();
    expect(waiting()).toEqual(["a"]);
  });

  it("keeps everything when the cookie has expired", async () => {
    server = async () => new Response("", { status: 401 });
    device.queue = [
      { ...item("a", true), seq: 1 },
      { ...item("b", true), seq: 2 },
    ];
    await flush();
    expect(waiting()).toEqual(["a", "b"]);
    expect(assign).toHaveBeenCalledWith("/access");
  });

  it("drops a refused write and remembers it", async () => {
    server = async () => Response.json({ refused: "No." });
    device.queue = [{ ...item("a", true), seq: 1 }];
    await flush();
    expect(waiting()).toEqual([]);
    expect(device.state.get("refused")).toEqual([
      { name: "a", day: "2026-12-30" },
    ]);
  });
});
