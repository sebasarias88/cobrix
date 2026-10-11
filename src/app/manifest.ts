import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Cobrix — Préstamos y rutas de cobro",
    short_name: "Cobrix",
    description: "Gestiona préstamos, rutas de cobro, caja y reportes desde el celular.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1622",
    theme_color: "#0b1622",
    lang: "es-CO",
    categories: ["finance", "business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Cobro del día", short_name: "Cobrar", url: "/collect", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Nuevo préstamo", short_name: "Prestar", url: "/loans/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
