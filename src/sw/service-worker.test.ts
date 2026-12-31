import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

const ORIGIN = "https://br.example.com";
const source = readFileSync(new URL("./service-worker.js", import.meta.url), {
  encoding: "utf8",
});

type Answer = Response & { type: string };
let network: (path: string) => Answer;
const stores = new Map<string, Map<string, Response>>();
const handlers: Record<string, (event: unknown) => void> = {};

const path = (request: string | Request) =>
  new URL(typeof request === "string" ? request : request.url, ORIGIN).pathname;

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

  it("leaves actions, the API and the access page to the network", () => {
    expect(request("/", "navigate", "POST")).toBeNull();
    expect(request("/api/data", "cors")).toBeNull();
    expect(request("/access")).toBeNull();
    expect(request("/", "cors")).toBeNull();
  });
});
