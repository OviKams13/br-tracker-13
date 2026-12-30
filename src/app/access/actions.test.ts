import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACCESS_COOKIE,
  accessCookieOptions,
  isValidAccessToken,
} from "@/lib/access";
import { FAKE_CODE, FAKE_SECRET } from "@/test/access";
import { enter } from "./actions";

const setCookie = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: setCookie }),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

function form(code?: string) {
  const data = new FormData();
  if (code !== undefined) data.set("code", code);
  return data;
}

beforeEach(() => {
  setCookie.mockReset();
  vi.stubEnv("ACCESS_CODE", FAKE_CODE);
  vi.stubEnv("ACCESS_COOKIE_SECRET", FAKE_SECRET);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("access action", () => {
  it("answers 'Wrong code' only after 1 second", async () => {
    vi.useFakeTimers();
    let answered = false;
    const answer = enter({}, form("not-the-code")).then((state) => {
      answered = true;
      return state;
    });

    await vi.advanceTimersByTimeAsync(999);
    expect(answered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await answer).toEqual({ error: "Wrong code" });
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("refuses an empty, missing or huge value", async () => {
    vi.useFakeTimers();
    for (const code of ["", undefined, "x".repeat(10_000)]) {
      const answer = enter({}, form(code));
      await vi.advanceTimersByTimeAsync(1000);
      expect(await answer).toEqual({ error: "Wrong code" });
    }
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("sets the signed cookie and opens the app with the right code", async () => {
    await expect(enter({}, form(FAKE_CODE))).rejects.toThrow("redirect:/");

    expect(setCookie).toHaveBeenCalledOnce();
    const [name, token, options] = setCookie.mock.calls[0];
    expect(name).toBe(ACCESS_COOKIE);
    expect(options).toEqual(accessCookieOptions);
    expect(token).not.toContain(FAKE_CODE);
    expect(await isValidAccessToken(token, FAKE_SECRET)).toBe(true);
  });
});
