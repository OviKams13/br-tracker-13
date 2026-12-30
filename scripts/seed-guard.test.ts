import { describe, expect, it } from "vitest";
import { seedTarget } from "./seed-guard";

const pooled = "postgresql://u:p@ep-dev-1-pooler.eu.neon.tech/db";
const env = {
  DATABASE_URL: pooled,
  SEED_DATABASE_HOST: "ep-dev-1.eu.neon.tech",
};

describe("seed guard", () => {
  it("accepts the named host, pooled or direct", () => {
    expect(seedTarget(env)).toBe(pooled);
    expect(
      seedTarget({
        ...env,
        SEED_DATABASE_HOST: "EP-DEV-1-pooler.eu.neon.tech",
      }),
    ).toBe(pooled);
  });

  it("refuses another database", () => {
    expect(() =>
      seedTarget({
        ...env,
        DATABASE_URL: "postgresql://u:p@ep-main-9-pooler.eu.neon.tech/db",
      }),
    ).toThrow("does not point at");
  });

  it.each([undefined, "", "   "])("refuses when no host is named (%j)", (h) => {
    expect(() => seedTarget({ ...env, SEED_DATABASE_HOST: h })).toThrow(
      "SEED_DATABASE_HOST is not set",
    );
  });

  it.each(["VERCEL_ENV", "VERCEL_TARGET_ENV"])(
    "refuses when %s is production",
    (name) => {
      expect(() => seedTarget({ ...env, [name]: "production" })).toThrow(
        "never runs on Production",
      );
    },
  );
});
