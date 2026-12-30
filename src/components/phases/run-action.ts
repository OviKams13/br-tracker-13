import type { ActionResult } from "@/app/(app)/phases/actions";

/** A lost connection becomes a message instead of an error page. */
export async function runAction(
  action: () => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await action();
  } catch {
    return { error: "That did not work. Check the connection and try again." };
  }
}
