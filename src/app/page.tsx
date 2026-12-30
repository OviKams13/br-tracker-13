import { requirePageAccess } from "@/lib/guard";

export default async function Home() {
  await requirePageAccess();

  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold">BR Tracker 13</h1>
    </main>
  );
}
