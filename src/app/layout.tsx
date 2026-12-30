import type { Metadata } from "next";
import { TimeZoneCookie } from "@/components/time-zone-cookie";
import "./globals.css";

export const metadata: Metadata = {
  title: "BR Tracker 13",
  description: "Daily study sessions of the Backend Roadmap",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans antialiased">
        <TimeZoneCookie />
        {children}
      </body>
    </html>
  );
}
