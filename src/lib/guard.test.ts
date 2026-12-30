import { beforeEach, describe, expect, it, vi } from "vitest";
import { FAKE_CODE, FAKE_SECRET } from "@/test/access";
import { ACCESS_COOKIE, createAccessToken } from "./access";
import { AccessDeniedError, requireAccess, requirePageAccess } from "./guard";

const request = vi.hoisted(() => ({ token: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "br_access" && request.token
        ? { name, value: request.token }
        : undefined,
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));

beforeEach(() => {
  request.token = undefined;
  vi.stubEnv("ACCESS_CODE", FAKE_CODE);
  vi.stubEnv("ACCESS_COOKIE_SECRET", FAKE_SECRET);
});

describe("guard", () => {
  it("uses the cookie of the app", () => {
    expect(ACCESS_COOKIE).toBe("br_access");
  });

  it("refuses a server action and redirects a page without the cookie", async () => {
    await expect(requireAccess()).rejects.toThrow(AccessDeniedError);
    await expect(requirePageAccess()).rejects.toThrow("redirect:/access");
  });

  it("refuses a wrong cookie", async () => {
    request.token = "yes";
    await expect(requireAccess()).rejects.toThrow(AccessDeniedError);
  });

  it("lets the right cookie through", async () => {
    request.token = await createAccessToken(FAKE_SECRET);
    await expect(requireAccess()).resolves.toBeUndefined();
    await expect(requirePageAccess()).resolves.toBeUndefined();
  });
});
