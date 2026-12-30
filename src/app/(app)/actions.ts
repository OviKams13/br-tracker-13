"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type Db, withDb } from "@/db/client";
import type { LocalNow } from "@/lib/dates";
import { requireAccess } from "@/lib/guard";
import { requestNow } from "@/lib/request-day";
import {
  checkSession,
  countForYesterday,
  uncheckSession,
} from "@/services/completions";
import { RuleError } from "@/services/errors";

const sessionId = z.uuid();

/** Validates, runs `work`, and turns a refused rule into a message. */
async function write(
  input: unknown,
  work: (db: Db, id: string, now: LocalNow) => Promise<unknown>,
): Promise<{ error?: string }> {
  const parsed = sessionId.safeParse(input);
  if (!parsed.success) return { error: "Unknown session. Reload the page." };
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
  return write(input, checkSession);
}

export async function uncheckSessionAction(input: unknown) {
  await requireAccess();
  return write(input, uncheckSession);
}

export async function countForYesterdayAction(input: unknown) {
  await requireAccess();
  return write(input, countForYesterday);
}
