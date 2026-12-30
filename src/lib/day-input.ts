/** What "Edit day" sends: only the rows that were changed. */
import { z } from "zod";
import { isDay } from "./dates";
import { MAX_SESSIONS } from "./phase-rules";

export const dayEditInput = z.object({
  day: z.string().refine(isDay),
  changes: z
    .array(
      z.object({
        sessionId: z.uuid(),
        checked: z.boolean(),
        /** `HH:MM`; empty = unknown */
        time: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/),
      }),
    )
    .max(MAX_SESSIONS),
});

export type DayEditInput = z.infer<typeof dayEditInput>;
