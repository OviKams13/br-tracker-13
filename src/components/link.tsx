"use client";

/**
 * The only `Link` of the app: `next/link` without prefetching, and without a
 * request when offline.
 *
 * Every page is read live, so a prefetch holds no content. Worse, in Next.js
 * 16.5.3 a navigation that starts while one is still in flight trusts it: the
 * router asks the server for the `<head>` only and the page stays empty.
 */
import NextLink from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { useNavigate } from "./offline/use-navigate";
import { useOffline } from "./offline/store";

type Props = Omit<ComponentProps<typeof NextLink>, "prefetch" | "href"> & {
  href: string;
};

export default function Link(props: Props) {
  const offline = useOffline();
  const navigate = useNavigate();

  const stayHere = (event: MouseEvent) => {
    event.preventDefault();
    let handled = false;
    props.onNavigate?.({ preventDefault: () => (handled = true) });
    if (handled) return;
    navigate[props.replace ? "replace" : "push"](props.href);
  };

  return (
    <NextLink
      {...props}
      prefetch={false}
      onClick={offline ? stayHere : props.onClick}
    />
  );
}
