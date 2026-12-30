"use client";

import { useActionState } from "react";
import { type AccessState, enter } from "@/app/access/actions";

const initialState: AccessState = {};

export function AccessForm() {
  const [state, formAction, pending] = useActionState(enter, initialState);

  return (
    <form action={formAction} className="flex w-full max-w-72 flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Access code
        <input
          type="password"
          name="code"
          autoComplete="current-password"
          required
          autoFocus
          maxLength={200}
          aria-describedby="access-error"
          // 16 px text: a smaller one makes iOS zoom on the field.
          className="bg-page h-11 rounded-md border px-3 text-base font-normal"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="bg-primary h-11 cursor-pointer rounded-md font-semibold disabled:cursor-default disabled:opacity-60"
      >
        Enter
      </button>
      <p
        id="access-error"
        role="alert"
        className="text-danger min-h-5 text-center text-sm"
      >
        {pending ? "" : state.error}
      </p>
    </form>
  );
}
