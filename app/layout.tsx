import type { Metadata, Viewport } from "next";

import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/500.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "./globals.css";

import { BillProvider } from "@/providers/bill-provider";

const SITE_URL = "https://splitdulu.vercel.app";

export const viewport: Viewport = {
  themeColor: "#C8F269",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "SplitDulu",
  title: {
    default: "SplitDulu — Split Bill Online Gratis & AI Scan Struk",
    template: "%s — SplitDulu",
  },
  description:
    "Kalkulator split bill online gratis untuk makan bareng. Scan struk dengan AI atau input manual — hitung diskon, service charge, PB1, dan ongkir pas sampai rupiah terakhir. Tanpa login.",
  keywords: [
    "split bill online",
    "kalkulator split bill",
    "bagi tagihan makan",
    "aplikasi split bill gratis",
    "scan struk ai",
    "hitung pb1 restoran",
    "hitung service charge restoran",
    "split bill gofood grabfood",
    "bagi bill whatsapp",
  ],
  authors: [{ name: "Malik Nahar", url: "https://www.instagram.com/malikismee/" }],
  creator: "Malik Nahar",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "/",
    siteName: "SplitDulu",
    title: "SplitDulu — Split Bill Tanpa Ribet & AI Scan Struk",
    description:
      "Bagi tagihan makan bareng pas sampai rupiah terakhir. Foto struk dengan AI atau input manual, lalu copy struk PNG langsung ke WhatsApp.",
  },
  twitter: {
    card: "summary_large_image",
    title: "SplitDulu — Split Bill Tanpa Ribet & AI Scan Struk",
    description:
      "Kalkulator split bill online gratis. Scan struk AI, hitung diskon, PB1, service & ongkir pas sampai rupiah terakhir.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  verification: {
    google: "2hT3wJpRq_HSQFmm41Q9VTuwMZ-BMJrh5VIfntpg78M",
  },
};

const webAppJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "SplitDulu",
  url: SITE_URL,
  description:
    "Kalkulator split bill online gratis untuk makan bareng dalam Rupiah (IDR) dengan fitur AI Scan Struk, perhitungan diskon, service charge, pajak PB1, ongkir, dan copy struk PNG ke WhatsApp.",
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript",
  inLanguage: "id",
  isAccessibleForFree: true,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "IDR",
  },
  featureList: [
    "AI Scan Struk restoran dan screenshot GoFood/GrabFood",
    "Mode Bagi Rata dan Per Item dengan item sharing & porsi custom",
    "Perhitungan diskon, service charge, pajak PB1, ongkir, dan pembulatan kasir",
    "Copy ringkasan WhatsApp dan copy struk PNG langsung ke clipboard",
    "Gratis tanpa login dan penyimpanan lokal di browser",
  ],
  author: {
    "@type": "Person",
    name: "Malik Nahar",
    url: "https://www.instagram.com/malikismee/",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppJsonLd) }}
        />
        <BillProvider>{children}</BillProvider>
      </body>
    </html>
  );
}
