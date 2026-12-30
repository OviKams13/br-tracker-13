"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type Db, withDb } from "@/db/client";
import { requireAccess } from "@/lib/guard";
import { newPhaseSchema, phaseEditSchema, phaseId } from "@/lib/phase-input";
import { requestToday } from "@/lib/request-day";
import { RuleError } from "@/services/errors";
import {
  cancelPlannedPhase,
  createPhase,
  endPhase,
  savePhaseEdit,
} from "@/services/phases";

export type ActionResult = { error?: string };

/** Validates, runs `work`, and turns a refused rule into a message. */
async function write<T>(
  schema: z.ZodType<T>,
  input: unknown,
  work: (db: Db, data: T, today: string) => Promise<unknown>,
): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const today = await requestToday();
    await withDb((db) => work(db, parsed.data, today));
  } catch (error) {
    if (error instanceof RuleError) return { error: error.message };
    throw error;
  }
  refresh();
  return {};
}

export async function createPhaseAction(input: unknown) {
  await requireAccess();
  return write(newPhaseSchema, input, createPhase);
}

export async function savePhaseAction(input: unknown) {
  await requireAccess();
  return write(phaseEditSchema, input, savePhaseEdit);
}

export async function endPhaseAction(input: unknown) {
  await requireAccess();
  return write(phaseId, input, endPhase);
}

export async function cancelPhaseAction(input: unknown) {
  await requireAccess();
  return write(phaseId, input, cancelPlannedPhase);
}
