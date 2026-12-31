import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGIN = "https://br.example.com";
const source = readFileSync(new URL("./service-worker.js", import.meta.url), {
  encoding: "utf8",
});

type Answer = Response & { type: string };
let network: (path: string) => Answer | Promise<Answer>;
const stores = new Map<string, Map<string, Response>>();
const handlers: Record<string, (event: unknown) => void> = {};

/** The address as the cache sees it: with its query. */
const path = (request: string | Request) => {
  const url = typeof request === "string" ? request : request.url;
  const { pathname, search } = new URL(url, ORIGIN);
  return pathname + search;
};

function answer(body: string, status = 200, redirected = false): Answer {
  const response = new Response(body, { status });
  Object.defineProperties(response, {
    type: { value: "basic" },
    redirected: { value: redirected },
  });
  return response as Answer;
}

const open = async (name: string) => {
  const store = stores.get(name) ?? new Map<string, Response>();
  stores.set(name, store);
  return {
    match: async (request: string | Request) =>
      store.get(path(request))?.clone(),
    put: async (request: string | Request, response: Response) => {
      store.set(path(request), response);
    },
  };
};
const caches = {
  open,
  keys: async () => [...stores.keys()],
  delete: async (name: string) => stores.delete(name),
  match: async (request: string | Request) => {
    for (const store of stores.values()) {
      const found = store.get(path(request));
      if (found) return found.clone();
    }
  },
};

beforeEach(() => {
  stores.clear();
  const self = {
    location: { origin: ORIGIN },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers[type] = handler;
    },
  };
  new Function("self", "caches", "fetch", "VERSION", "OFFLINE", source)(
    self,
    caches,
    async (request: string | Request) => network(path(request)),
    "new",
    "/offline",
  );
});

afterEach(() => {
  vi.useRealTimers();
});

async function emit(type: string, data: object = {}) {
  let done: Promise<unknown> = Promise.resolve();
  handlers[type]({ ...data, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
}

/** What the worker answers, or null if it lets the browser do it. */
function request(url: string, mode = "navigate", method = "GET") {
  let response: Promise<Response> | null = null;
  handlers.fetch({
    request: { url: `${ORIGIN}${url}`, method, mode },
    respondWith: (p: Promise<Response>) => (response = p),
  });
  return response as Promise<Response> | null;
}

const offlineHtml = `<script src="/_next/static/chunks/a.js"></script>
  <script>push("static/chunks/b.css")</script>`;
const signedIn = (url: string) =>
  answer(url === "/offline" ? offlineHtml : "file");
const kept = () => [...(stores.get("br-new")?.keys() ?? [])].sort();

describe("service worker", () => {
  it("keeps the offline page with every file it names", async () => {
    stores.set("br-old", new Map());
    network = signedIn;
    await emit("message", { data: "keep" });
    expect(kept()).toEqual([
      "/_next/static/chunks/a.js",
      "/_next/static/chunks/b.css",
      "/favicon.ico",
      "/icons/icon.svg",
      "/manifest.webmanifest",
      "/offline",
    ]);
    expect(await caches.keys()).toEqual(["br-new"]);
  });

  const keptFrom = async (html: string) => {
    network = (url) => answer(url === "/offline" ? html : "file");
    await emit("message", { data: "keep" });
    return kept().filter((url) => url.startsWith("/_next/"));
  };

  it("keeps the files of the immutable folder", async () => {
    expect(
      await keptFrom(`<link href="/_next/static/immutable/media/f.woff2">
        <link href="/_next/static/immutable/chunks/b.css">
        <script src="/_next/static/immutable/chunks/a.js"></script>
        <script>push("static/immutable/chunks/c.js")</script>`),
    ).toEqual([
      "/_next/static/immutable/chunks/a.js",
      "/_next/static/immutable/chunks/b.css",
      "/_next/static/immutable/chunks/c.js",
      "/_next/static/immutable/media/f.woff2",
    ]);
  });

  it("keeps the query of a file, as the page asks for it", async () => {
    expect(
      await keptFrom(`<script src="/_next/static/chunks/a.js?dpl=d1&amp;v=2">
        </script><script>push("static/chunks/b.js?dpl=d1\\")</script>`),
    ).toEqual([
      "/_next/static/chunks/a.js?dpl=d1&v=2",
      "/_next/static/chunks/b.js?dpl=d1",
    ]);
  });

  it("never keeps an offline page without its scripts", async () => {
    stores.set("br-old", new Map());
    network = (url) =>
      answer(
        url === "/offline"
          ? `<link href="/_next/static/chunks/b.css">Loading…`
          : "file",
      );
    await emit("install");
    await emit("activate");
    expect(kept()).toEqual([]);
    expect(stores.has("br-old")).toBe(true);
  });

  it("never keeps a redirect or an error, and keeps the old cache then", async () => {
    for (const bad of [answer("", 200, true), answer("", 500)]) {
      stores.clear();
      stores.set("br-old", new Map());
      network = () => bad;
      await emit("install");
      await emit("activate");
      expect(kept()).toEqual([]);
      expect(stores.has("br-old")).toBe(true);
    }
  });

  it("asks the network for pages, then falls back to the offline page", async () => {
    network = signedIn;
    await emit("message", { data: "keep" });

    network = () => answer("broken", 500);
    expect((await request("/?day=2026-12-30"))!.status).toBe(500);

    network = () => {
      throw new TypeError("offline");
    };
    expect(await (await request("/phases"))!.text()).toBe(offlineHtml);
  });

  it("shows the offline page after 8 seconds without an answer", async () => {
    network = signedIn;
    await emit("message", { data: "keep" });

    vi.useFakeTimers();
    network = () => new Promise<Answer>(() => {});
    let shown: Response | undefined;
    void request("/")!.then((response) => (shown = response));
    await vi.advanceTimersByTimeAsync(7999);
    expect(shown).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(await shown!.text()).toBe(offlineHtml);
  });

  it("leaves actions, the API and the access page to the network", () => {
    expect(request("/", "navigate", "POST")).toBeNull();
    expect(request("/api/data", "cors")).toBeNull();
    expect(request("/access")).toBeNull();
    expect(request("/", "cors")).toBeNull();
  });
});
