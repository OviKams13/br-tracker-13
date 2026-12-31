import type { Metadata } from "next";
import { ServerData } from "@/components/offline/server-data";
import { PhasesScreen } from "@/components/phases/phases-screen";
import { withDb } from "@/db/client";
import { requirePageAccess } from "@/lib/guard";
import { renderStamp, requestToday } from "@/lib/request-day";
import { readData } from "@/services/data";
import { changeHistory, phasesView } from "@/lib/views";

export const metadata: Metadata = { title: "Phases · BR Tracker 13" };

export default async function PhasesPage() {
  await requirePageAccess();
  const today = await requestToday();
  const data = await withDb(readData);

  return (
    <>
      <ServerData stamp={renderStamp()} />
      <PhasesScreen
        view={phasesView(data, today)}
        changes={changeHistory(data, today)}
        today={today}
      />
    </>
  );
}
