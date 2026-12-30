import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccessDeniedError } from "@/lib/guard";
import { FAKE_CODE, FAKE_SECRET } from "@/test/access";
import * as actions from "./actions";

const withDb = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/db/client", () => ({ withDb }));

beforeEach(() => {
  vi.stubEnv("ACCESS_CODE", FAKE_CODE);
  vi.stubEnv("ACCESS_COOKIE_SECRET", FAKE_SECRET);
});

describe("actions of app phases", () => {
  it.each(Object.entries(actions))(
    "%s refuses without the cookie, before the database",
    async (_name, action) => {
      await expect(action({})).rejects.toThrow(AccessDeniedError);
      expect(withDb).not.toHaveBeenCalled();
    },
  );
});
