import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Buat Split Bill",
  description:
    "Foto struk pakai AI atau input pesanan per item & bagi rata. Hitung diskon, service charge, pajak PB1, dan ongkir otomatis.",
  alternates: {
    canonical: "/split",
  },
  openGraph: {
    title: "Buat Split Bill — SplitDulu",
    description:
      "Foto struk pakai AI atau input manual — diskon, PB1, service, dan ongkir langsung terhitung pas sampai rupiah terakhir.",
    url: "/split",
  },
};

export default function SplitLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
