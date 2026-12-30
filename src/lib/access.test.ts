import { SignJWT, UnsecuredJWT } from "jose";
import { describe, expect, it } from "vitest";
import { FAKE_CODE, FAKE_SECRET, OTHER_SECRET } from "@/test/access";
import {
  accessCookieOptions,
  createAccessToken,
  isRightCode,
  isValidAccessToken,
} from "./access";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("access code", () => {
  it("accepts only the exact code", () => {
    expect(isRightCode(FAKE_CODE, FAKE_CODE)).toBe(true);
    for (const typed of [
      "",
      "test",
      `${FAKE_CODE} `,
      FAKE_CODE.toUpperCase(),
    ]) {
      expect(isRightCode(typed, FAKE_CODE)).toBe(false);
    }
  });
});

describe("access cookie", () => {
  it("is httpOnly, secure and lasts 1 year", () => {
    expect(accessCookieOptions).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
    });
  });

  it("accepts its own token", async () => {
    const token = await createAccessToken(FAKE_SECRET);
    expect(await isValidAccessToken(token, FAKE_SECRET)).toBe(true);
  });

  it("refuses a token after 1 year, not before", async () => {
    const past = (days: number) => new Date(Date.now() - days * DAY_MS);
    const recent = await createAccessToken(FAKE_SECRET, past(364));
    const old = await createAccessToken(FAKE_SECRET, past(366));
    expect(await isValidAccessToken(recent, FAKE_SECRET)).toBe(true);
    expect(await isValidAccessToken(old, FAKE_SECRET)).toBe(false);
  });

  it("refuses a missing, changed or foreign token", async () => {
    const token = await createAccessToken(FAKE_SECRET);
    const [header, , signature] = token.split(".");
    const forged = `${header}.${btoa('{"sub":"owner","exp":9999999999}')}.${signature}`;
    const unsigned = new UnsecuredJWT({ sub: "owner" })
      .setExpirationTime("1y")
      .encode();
    const noExpiry = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("owner")
      .sign(new TextEncoder().encode(FAKE_SECRET));

    for (const bad of [undefined, "", "yes", forged, unsigned, noExpiry]) {
      expect(await isValidAccessToken(bad, FAKE_SECRET)).toBe(false);
    }
    expect(await isValidAccessToken(token, OTHER_SECRET)).toBe(false);
  });
});
