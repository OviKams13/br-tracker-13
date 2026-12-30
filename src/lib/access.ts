/**
 * Access code (F1): comparison of the code, and the signed cookie.
 * No Next.js import here, so `proxy.ts`, the server code and the tests share it.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

export const ACCESS_COOKIE = "br_access";
export const ACCESS_PATH = "/access";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
const SUBJECT = "owner";
const ALGORITHM = "HS256";

export const accessCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: ONE_YEAR_SECONDS,
} as const;

/** The time of the comparison does not depend on how much of the code is right. */
export function isRightCode(typed: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(typed), digest(expected));
}

function key(secret: string) {
  return new TextEncoder().encode(secret);
}

/** Value of the cookie: a token that expires one year after `now`. */
export function createAccessToken(
  secret: string,
  now: Date = new Date(),
): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(SUBJECT)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + ONE_YEAR_SECONDS)
    .sign(key(secret));
}

/** False for a missing, changed, expired or wrongly signed cookie. */
export async function isValidAccessToken(
  token: string | undefined,
  secret: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    await jwtVerify(token, key(secret), {
      algorithms: [ALGORITHM],
      subject: SUBJECT,
      requiredClaims: ["exp"],
    });
    return true;
  } catch {
    return false;
  }
}
