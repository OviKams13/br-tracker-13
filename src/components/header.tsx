import { SyncStatus } from "./offline/status";
import { Logo } from "./logo";
import { NavTabs } from "./nav-tabs";

export function Header() {
  return (
    <header className="bg-header border-b">
      <div className="flex items-center gap-3 px-4 pt-3 pb-2 sm:px-6">
        <Logo className="h-[18px] w-auto" />
        <span className="text-sm font-semibold">BR Tracker 13</span>
        <SyncStatus />
      </div>
      <NavTabs />
    </header>
  );
}
