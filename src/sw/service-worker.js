/**
 * Opens the app without internet. Written by hand (D-12); `VERSION` and
 * `OFFLINE` are added in front of it by `/sw.js`.
 *
 * Static files come from the cache, pages from the network first, then the kept
 * offline page. Only good answers are kept: never a redirect, an error, a server
 * action or anything under `/api/`.
 */
/* global VERSION, OFFLINE */
const CACHE = `br-${VERSION}`;
const PAGES = ["/", "/phases", "/phases/new", OFFLINE];
const PUBLIC_FILES = ["/favicon.ico", "/manifest.webmanifest"];

const isStatic = (path) => path.startsWith("/_next/static/");
const isPublicFile = (path) =>
  path.startsWith("/icons/") || PUBLIC_FILES.includes(path);
const isGood = (response) =>
  response.status === 200 && !response.redirected && response.type === "basic";

async function put(cache, url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!isGood(response)) throw new Error(`Not kept: ${url}`);
  await cache.put(url, response);
}

/** The offline page, then every file it names. It goes in last. */
async function keep() {
  const response = await fetch(OFFLINE, {
    cache: "no-store",
    redirect: "manual",
  });
  // Signed out, this is a redirect to the access page: keep what is there.
  if (!isGood(response)) return;
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = new Set(
    [...html.matchAll(/static\/(?:chunks|media)\/[\w.~-]+/g)].map(
      (match) => `/_next/${match[0]}`,
    ),
  );
  await Promise.all(
    [...files].map(async (url) => {
      if (!(await cache.match(url))) await put(cache, url);
    }),
  );
  await Promise.all(
    [...PUBLIC_FILES, "/icons/icon.svg"].map((url) =>
      put(cache, url).catch(() => {}),
    ),
  );
  await cache.put(OFFLINE, response);
  await dropOld();
}

/** A new version replaces the old cache, once it can open the app itself. */
async function dropOld() {
  const cache = await caches.open(CACHE);
  if (!(await cache.match(OFFLINE))) return;
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith("br-") && name !== CACHE)
      .map((name) => caches.delete(name)),
  );
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // A failure here must not stop the new version from taking over.
  event.waitUntil(keep().catch(() => {}));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(dropOld().then(() => self.clients.claim()));
});

self.addEventListener("message", (event) => {
  if (event.data === "keep") event.waitUntil(keep().catch(() => {}));
});

async function cacheFirst(request) {
  const kept = await caches.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (isGood(response)) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

/** An answer of the server, good or not, is passed on as it is. */
async function page(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const kept = await caches.match(OFFLINE, { ignoreVary: true });
    if (kept) return kept;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isStatic(url.pathname) || isPublicFile(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate" && PAGES.includes(url.pathname)) {
    event.respondWith(page(request));
  }
});
