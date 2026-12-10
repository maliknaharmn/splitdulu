import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: "https://splitdulu.vercel.app/",
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://splitdulu.vercel.app/split",
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];
}
