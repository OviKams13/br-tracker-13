/** Validation of what the browser sends to the server actions of app phases. */
import { z } from "zod";
import { isDay } from "@/lib/dates";
import { MAX_NAME_LENGTH, MAX_SESSIONS } from "@/lib/phase-rules";
import { GREY } from "@/lib/session-colors";

const name = z
  .string()
  .trim()
  .min(1, "A name cannot be empty.")
  .max(MAX_NAME_LENGTH, `A name has ${MAX_NAME_LENGTH} characters at most.`);

const day = z.string().refine(isDay, "Enter a valid date.");

/** 0 to 8 are offered; 9 (grey) only stays on a row that already has it. */
const color = z.number().int().min(0).max(GREY);

const count = {
  min: "Keep at least 1 session.",
  max: `A phase has ${MAX_SESSIONS} sessions at most.`,
};

export const phaseId = z.uuid();

export const newPhaseSchema = z.object({
  name,
  startDate: day,
  sessions: z
    .array(z.object({ name, color }))
    .min(1, count.min)
    .max(MAX_SESSIONS, count.max),
});

const draftSession = z.object({
  /** Absent for an added session */
  id: z.uuid().optional(),
  name,
  color,
  /** True when "Replace with…" was used: the history says "replaced by" */
  replaced: z.boolean().optional(),
});

export const phaseEditSchema = z.object({
  phaseId,
  name,
  startDate: day,
  sessions: z
    .array(draftSession)
    .min(1, count.min)
    .max(MAX_SESSIONS, count.max),
  /** The list the draft was made from, to detect a change made elsewhere */
  base: z
    .array(z.object({ id: z.uuid(), name: z.string(), color }))
    .max(MAX_SESSIONS),
});

export type NewPhaseInput = z.infer<typeof newPhaseSchema>;
export type PhaseEditInput = z.infer<typeof phaseEditSchema>;
export type DraftSession = z.infer<typeof draftSession>;
