import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_COOKIE, createAccessToken } from "@/lib/access";
import { FAKE_CODE, FAKE_SECRET } from "@/test/access";
import { config, proxy } from "./proxy";

const origin = "https://br.example.com";

function send(path: string, options: { method?: string; token?: string } = {}) {
  const headers = new Headers();
  if (options.token) {
    headers.set("cookie", `${ACCESS_COOKIE}=${options.token}`);
  }
  return proxy(
    new NextRequest(`${origin}${path}`, { method: options.method, headers }),
  );
}

const passes = (response: Response) =>
  response.headers.get("x-middleware-next") === "1";

beforeEach(() => {
  vi.stubEnv("ACCESS_CODE", FAKE_CODE);
  vi.stubEnv("ACCESS_COOKIE_SECRET", FAKE_SECRET);
});

describe("proxy", () => {
  it("redirects every page to the access page without the cookie", async () => {
    for (const path of ["/", "/phases", "/access/more"]) {
      const response = await send(path);
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`${origin}/access`);
    }
  });

  it("refuses a POST without the cookie", async () => {
    const response = await send("/", { method: "POST" });
    expect(response.status).toBe(401);
    expect(passes(response)).toBe(false);
  });

  it("answers 401 to the API, never with the access page", async () => {
    for (const path of ["/api/data", "/api/checks", "/api/ping"]) {
      const response = await send(path);
      expect(response.status, path).toBe(401);
    }
  });

  it("protects the offline page", async () => {
    expect((await send("/offline")).status).toBe(307);
  });

  it("leaves the access page open", async () => {
    expect(passes(await send("/access"))).toBe(true);
    expect(passes(await send("/access", { method: "POST" }))).toBe(true);
  });

  it("lets the right cookie through", async () => {
    const token = await createAccessToken(FAKE_SECRET);
    expect(passes(await send("/", { token }))).toBe(true);
    expect(passes(await send("/", { token, method: "POST" }))).toBe(true);
  });

  it("runs on pages, not on Next.js files, icons, manifest and worker", () => {
    const runsOn = (url: string) =>
      unstable_doesMiddlewareMatch({ config, url });
    for (const url of ["/", "/access", "/phases", "/iconsx", "/a.png"]) {
      expect(runsOn(url), url).toBe(true);
    }
    for (const url of [
      "/_next/static/chunks/a.js",
      "/icons/icon.svg",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-512.png",
      "/icons/apple-icon-180.png",
      "/favicon.ico",
      "/manifest.webmanifest",
      "/sw.js",
    ]) {
      expect(runsOn(url), url).toBe(false);
    }
  });
});
