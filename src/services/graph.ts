/** Read side of the contribution graph: loads the rows, `lib/` does the sums. */
import type { Db } from "@/db/client";
import { graphView } from "@/lib/views";
import { readData } from "./data";

export async function getGraphView(db: Db, today: string, requested?: unknown) {
  return graphView(await readData(db), today, requested);
}
