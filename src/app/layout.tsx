import type { Metadata, Viewport } from "next";
import { TimeZoneCookie } from "@/components/time-zone-cookie";
import "./globals.css";

export const metadata: Metadata = {
  title: "BR Tracker 13",
  description: "Daily study sessions of the Backend Roadmap",
  // Made by `npm run icons`. No SVG here: the 16 px icon has its own drawing.
  icons: {
    icon: { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
    apple: { url: "/icons/apple-icon-180.png", sizes: "180x180" },
  },
};

/** The colour of the top header, for the bar of an installed window */
export const viewport: Viewport = { themeColor: "#010409" };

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
