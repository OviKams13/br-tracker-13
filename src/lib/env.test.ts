import { describe, expect, it } from "vitest";
import { databaseEnv, migrationEnv } from "./env";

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
