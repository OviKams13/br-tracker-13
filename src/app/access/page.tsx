import type { Metadata } from "next";
import Image from "next/image";
import { AccessForm } from "@/components/access-form";

export const metadata: Metadata = { title: "Access · BR Tracker 13" };

export default function AccessPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
      <Image src="/icons/icon.svg" alt="" width={96} height={96} unoptimized />
      <h1 className="text-xl font-semibold">BR Tracker 13</h1>
      <AccessForm />
    </main>
  );
}
