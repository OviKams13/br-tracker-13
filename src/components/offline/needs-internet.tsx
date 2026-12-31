"use client";

/** Said beside the buttons that are disabled offline (D-15). */
import Link from "@/components/link";
import { primaryButton } from "@/components/buttons";
import { useOffline } from "./store";

export function NeedsInternet() {
  return useOffline() ? (
    <span className="text-muted text-xs">Needs internet</span>
  ) : null;
}

export function NewPhaseLink() {
  return useOffline() ? (
    <span className="flex items-center gap-2">
      <NeedsInternet />
      <button type="button" disabled className={primaryButton}>
        New phase
      </button>
    </span>
  ) : (
    <Link href="/phases/new" className={primaryButton}>
      New phase
    </Link>
  );
}
