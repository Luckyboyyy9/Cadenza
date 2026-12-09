import type { MetadataRoute } from "next";
import { PWA_BACKGROUND_COLOR, PWA_THEME_COLOR } from "@/lib/pwa/constants";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cadenza — Pelatih Lari Pribadi",
    short_name: "Cadenza",
    description:
      "Pelatih lari adaptif berbahasa Indonesia dengan 12 aturan keselamatan dan dukungan offline.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: PWA_BACKGROUND_COLOR,
    theme_color: PWA_THEME_COLOR,
    lang: "id",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Hari Ini",
        short_name: "Hari Ini",
        description: "Lihat sesi latihan hari ini dan jam lari terbaik",
        url: "/today",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Rencana Latihan",
        short_name: "Rencana",
        description: "Buka agenda mingguan dan kalender latihan",
        url: "/plan",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Progres",
        short_name: "Progres",
        description: "Pantau konsistensi, efisiensi, dan rekor pribadi",
        url: "/progress",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Catat Lari",
        short_name: "Catat Lari",
        description: "Catat hasil lari atau Skala Usaha hari ini",
        url: "/today?shortcut=log",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
