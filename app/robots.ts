import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/split"],
        disallow: ["/api/", "/result"],
      },
    ],
    sitemap: "https://splitdulu.vercel.app/sitemap.xml",
    host: "https://splitdulu.vercel.app",
  };
}
