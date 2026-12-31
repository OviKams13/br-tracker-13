/** The contribution activity (F9): the days where something happened. */
import type { Db } from "@/db/client";
import { activity } from "@/lib/views";
import { readData } from "./data";

export async function getActivity(db: Db, today: string, pages = 1) {
  return activity(await readData(db), today, pages);
}
