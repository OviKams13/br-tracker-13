/**
 * Checks of the access cookie on the server.
 *
 * `proxy.ts` is not enough alone: every page calls `requirePageAccess()`, and
 * every server action calls `requireAccess()` before anything else. The only
 * exception is the action that checks the code.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_COOKIE, ACCESS_PATH, isValidAccessToken } from "@/lib/access";
import { accessEnv } from "@/lib/env";

export class AccessDeniedError extends Error {
  constructor() {
    super("Access denied");
    this.name = "AccessDeniedError";
  }
}

async function hasAccess(): Promise<boolean> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  return isValidAccessToken(token, accessEnv().ACCESS_COOKIE_SECRET);
}

/** First line of every server action: nothing runs without the cookie. */
export async function requireAccess(): Promise<void> {
  if (!(await hasAccess())) throw new AccessDeniedError();
}

/** First line of every page: sends to the access page without the cookie. */
export async function requirePageAccess(): Promise<void> {
  if (!(await hasAccess())) redirect(ACCESS_PATH);
}
