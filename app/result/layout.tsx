import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hasil Split Bill",
  description: "Ringkasan pembagian tagihan dan struk PNG siap kirim ke grup WhatsApp.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ResultLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
