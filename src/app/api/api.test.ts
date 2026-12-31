import { beforeEach, describe, expect, it, vi } from "vitest";
import { FAKE_CODE, FAKE_SECRET } from "@/test/access";
import { POST } from "./checks/route";
import { GET } from "./data/route";

const withDb = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/db/client", () => ({ withDb }));

beforeEach(() => {
  vi.stubEnv("ACCESS_CODE", FAKE_CODE);
  vi.stubEnv("ACCESS_COOKIE_SECRET", FAKE_SECRET);
});

describe("API without the cookie", () => {
  it("refuses before the database", async () => {
    const post = new Request("https://br.example.com/api/checks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect((await POST(post)).status).toBe(401);
    expect((await GET()).status).toBe(401);
    expect(withDb).not.toHaveBeenCalled();
  });
});
