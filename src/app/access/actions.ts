"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  ACCESS_COOKIE,
  accessCookieOptions,
  createAccessToken,
  isRightCode,
} from "@/lib/access";
import { accessEnv } from "@/lib/env";

const WRONG_CODE_DELAY_MS = 1000;

const formSchema = z.object({ code: z.string().min(1).max(200) });

export type AccessState = { error?: string };

/** The one server action open without the cookie. */
export async function enter(
  _state: AccessState,
  formData: FormData,
): Promise<AccessState> {
  const form = formSchema.safeParse({ code: formData.get("code") });
  const env = accessEnv();

  if (!form.success || !isRightCode(form.data.code, env.ACCESS_CODE)) {
    // Slows down guessing (R-06).
    await new Promise((resolve) => setTimeout(resolve, WRONG_CODE_DELAY_MS));
    return { error: "Wrong code" };
  }

  (await cookies()).set(
    ACCESS_COOKIE,
    await createAccessToken(env.ACCESS_COOKIE_SECRET),
    accessCookieOptions,
  );
  redirect("/");
}
