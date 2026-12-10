import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SplitDulu — Split Bill Tanpa Ribet",
    short_name: "SplitDulu",
    description:
      "Kalkulator split bill online gratis dengan AI Scan Struk. Hitung diskon, PB1, service, dan ongkir pas sampai rupiah terakhir.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8F9F3",
    theme_color: "#C8F269",
    lang: "id",
    icons: [
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
