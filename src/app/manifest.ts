import type { MetadataRoute } from "next";

/** Served at `/manifest.webmanifest`, without the access code (F11). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BR Tracker 13",
    short_name: "BR13",
    description: "Daily study sessions of the Backend Roadmap",
    start_url: "/",
    display: "standalone",
    background_color: "#0D1117",
    theme_color: "#010409",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
