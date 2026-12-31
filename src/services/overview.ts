/** Read side of the Phases page. */
import type { Db } from "@/db/client";
import { changeHistory, phasesView } from "@/lib/views";
import { readData } from "./data";

export async function getPhasesView(db: Db, today: string) {
  return phasesView(await readData(db), today);
}

export async function getChangeHistory(db: Db, today: string) {
  return changeHistory(await readData(db), today);
}
