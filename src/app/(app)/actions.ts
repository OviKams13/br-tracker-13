"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type Db, withDb } from "@/db/client";
import type { LocalNow } from "@/lib/dates";
import { dayEditInput } from "@/lib/day-input";
import { requireAccess } from "@/lib/guard";
import { requestNow } from "@/lib/request-day";
import {
  checkSession,
  countForYesterday,
  uncheckSession,
} from "@/services/completions";
import { saveDay } from "@/services/days";
import { RuleError } from "@/services/errors";

const sessionId = z.uuid();

/** Validates, runs `work`, and turns a refused rule into a message. */
async function write<T>(
  schema: z.ZodType<T>,
  input: unknown,
  work: (db: Db, data: T, now: LocalNow) => Promise<unknown>,
): Promise<{ error?: string }> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "That is not valid. Reload the page." };
  let error: string | undefined;
  try {
    const now = await requestNow();
    await withDb((db) => work(db, parsed.data, now));
  } catch (caught) {
    if (!(caught instanceof RuleError)) throw caught;
    error = caught.message;
  }
  // Also after a refusal: the page was showing something out of date.
  refresh();
  return { error };
}

export async function checkSessionAction(input: unknown) {
  await requireAccess();
  return write(sessionId, input, checkSession);
}

export async function uncheckSessionAction(input: unknown) {
  await requireAccess();
  return write(sessionId, input, uncheckSession);
}

export async function countForYesterdayAction(input: unknown) {
  await requireAccess();
  return write(sessionId, input, countForYesterday);
}

export async function saveDayAction(input: unknown) {
  await requireAccess();
  return write(dayEditInput, input, (db, data, now) =>
    saveDay(db, data, now.day),
  );
}
