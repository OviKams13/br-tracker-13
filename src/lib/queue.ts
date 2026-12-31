/**
 * The writes of the Today list (F12, D-15), as they wait on the device and as
 * they travel to the server. Pure: no browser and no database here.
 */
import { z } from "zod";
import type { AppData } from "./app-data";
import { addDays, isDay, isTimeZone } from "./dates";

const day = z.string().refine(isDay);

export const operationSchema = z
  .object({
    id: z.uuid(),
    type: z.enum(["check", "uncheck", "yesterday"]),
    sessionId: z.uuid(),
    /** The day of the device at the click (D-16) */
    day,
    /** Local date and time of the click, or of the check moved to yesterday */
    doneAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?$/)
      .nullable(),
    zone: z.string().refine(isTimeZone),
  })
  .refine((op) => op.type !== "check" || op.doneAt?.startsWith(op.day));

export type Operation = z.infer<typeof operationSchema>;

/** What `/api/checks` receives. */
export const sendSchema = z.object({
  op: operationSchema,
  /** True: sent at the click, so the server gives the day and the time (D-04) */
  live: z.boolean(),
});

/** What it answers: saved, with the day and time used, or refused for good. */
export type SendAnswer =
  { saved: { day: string; doneAt: string | null } } | { refused: string };

export type Applied = Pick<
  Operation,
  "id" | "type" | "sessionId" | "day" | "doneAt"
>;

/** The rows as they will be once these writes are saved. */
export function applyOperations(data: AppData, ops: Applied[]): AppData {
  let { checks } = data;
  for (const { id, type, sessionId, day, doneAt } of ops) {
    const at = (d: string) => (c: AppData["checks"][number]) =>
      c.sessionId === sessionId && c.day === d;
    if (type === "check") {
      // A second check of the same day is ignored, as on the server.
      if (!checks.some(at(day))) {
        checks = [...checks, { id, sessionId, day, doneAt }];
      }
    } else if (type === "uncheck") {
      checks = checks.filter((c) => !at(day)(c));
    } else {
      const yesterday = addDays(day, -1);
      if (!checks.some(at(yesterday))) {
        checks = checks.map((c) => (at(day)(c) ? { ...c, day: yesterday } : c));
      }
    }
  }
  return { ...data, checks };
}
