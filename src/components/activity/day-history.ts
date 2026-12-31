/**
 * How a day opens and closes in the history of the browser. On a phone the sheet
 * gets an entry of its own, so that Back closes it and stays on the Overview.
 */
import type { useRouter } from "next/navigation";

type Router = ReturnType<typeof useRouter>;

/** True while the entry under the current one is the Overview without the day. */
let pushed = false;

/** Below the `lg` breakpoint of Tailwind, the day is a sheet. */
const isPhone = () => !window.matchMedia("(min-width: 64rem)").matches;

export function showDay(router: Router, href: string, alreadyOpen: boolean) {
  if (!alreadyOpen) pushed = isPhone();
  if (pushed && !alreadyOpen) router.push(href, { scroll: false });
  else router.replace(href, { scroll: false });
}

/** "Close", the dimmed page and Escape. */
export function closeDay(router: Router, href: string) {
  if (!pushed) return router.replace(href, { scroll: false });
  pushed = false;
  router.back();
}
