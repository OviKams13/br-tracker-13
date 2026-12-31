/** Every row, for the copy kept on the device (F12). */
import { withDb } from "@/db/client";
import { AccessDeniedError, requireAccess } from "@/lib/guard";
import { readData } from "@/services/data";

export async function GET() {
  try {
    await requireAccess();
  } catch (error) {
    if (!(error instanceof AccessDeniedError)) throw error;
    return new Response("Access denied", { status: 401 });
  }
  return Response.json(await withDb(readData), {
    headers: { "cache-control": "no-store" },
  });
}
