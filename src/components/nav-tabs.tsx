"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OverviewIcon, PhasesIcon } from "./icons";

const TABS = [
  { href: "/", label: "Overview", Icon: OverviewIcon },
  { href: "/phases", label: "Phases", Icon: PhasesIcon },
];

export function NavTabs() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-2 px-2 sm:px-4">
      {TABS.map(({ href, label, Icon }) => {
        const active =
          href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex h-11 items-center gap-2 border-b-2 px-3 text-sm sm:h-10 ${
              active ? "border-tab font-semibold" : "border-transparent"
            }`}
          >
            <Icon className="text-muted" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
