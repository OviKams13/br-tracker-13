/**
 * The writes of the Today list. A fixed address, not a server action: a page kept
 * open or cached from an older deployment can still send its queue.
 */
import { withDb } from "@/db/client";
import { localNow } from "@/lib/dates";
import { AccessDeniedError, requireAccess } from "@/lib/guard";
import { sendSchema } from "@/lib/queue";
import { requestNow } from "@/lib/request-day";
import { answer, saveLate, saveLive } from "@/services/sync";

/** A device clock a little ahead must not turn a check into "a day to come". */
const CLOCK_MARGIN_MS = 5 * 60 * 1000;

export async function POST(request: Request) {
  try {
    await requireAccess();
  } catch (error) {
    if (!(error instanceof AccessDeniedError)) throw error;
    return new Response("Access denied", { status: 401 });
  }
  // A form of another site cannot send this type without being asked first.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response("Expected JSON", { status: 415 });
  }
  const body = sendSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response("Not valid", { status: 400 });
  const { op, live } = body.data;

  const result = await withDb((db) =>
    answer(async () => {
      if (live) return saveLive(db, op, await requestNow());
      const soon = new Date(Date.now() + CLOCK_MARGIN_MS);
      return saveLate(db, op, localNow(op.zone, soon).day);
    }),
  );
  return Response.json(result);
}
