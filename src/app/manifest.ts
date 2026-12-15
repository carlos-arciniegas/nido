import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

  return {
    name: "Nido — Inventario del hogar",
    short_name: "Nido",
    description:
      "Inventario de tu hogar, lista de compras, lectura de facturas y seguimiento de precios.",
    start_url: `${basePath}/`,
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#2F5D50",
    orientation: "portrait",
    icons: [
      {
        src: `${basePath}/icon.svg`,
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
