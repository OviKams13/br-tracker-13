import { describe, expect, it } from "vitest";
import { accessEnv, databaseEnv, migrationEnv } from "./env";

const url = "postgresql://user:s3cret@ep-test.example.com/db?sslmode=require";

describe("environment", () => {
  it("accepts a Postgres connection string", () => {
    expect(databaseEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
    expect(
      migrationEnv({ DATABASE_URL_UNPOOLED: url }).DATABASE_URL_UNPOOLED,
    ).toBe(url);
  });

  it("names the missing variable", () => {
    expect(() => databaseEnv({})).toThrow("DATABASE_URL");
    expect(() => migrationEnv({ DATABASE_URL: url })).toThrow(
      "DATABASE_URL_UNPOOLED",
    );
  });

  it("refuses another kind of value without showing it", () => {
    let message = "";
    try {
      databaseEnv({ DATABASE_URL: "https://user:s3cret@example.com" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("s3cret");
  });
});

describe("access environment", () => {
  const values = {
    ACCESS_CODE: "test-code-not-real",
    ACCESS_COOKIE_SECRET: "test-secret-not-real-0123456789abcdef",
  };

  it("accepts a long code and a long secret", () => {
    expect(accessEnv(values)).toEqual(values);
  });

  it("names the missing variables", () => {
    expect(() => accessEnv({})).toThrow(/ACCESS_CODE.*ACCESS_COOKIE_SECRET/);
  });

  it("refuses short values without showing them", () => {
    let message = "";
    try {
      accessEnv({ ACCESS_CODE: "short-one", ACCESS_COOKIE_SECRET: "tiny-one" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("ACCESS_CODE");
    expect(message).toContain("ACCESS_COOKIE_SECRET");
    expect(message).not.toContain("short-one");
    expect(message).not.toContain("tiny-one");
  });
});
