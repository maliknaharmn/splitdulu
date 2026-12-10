import { ArrowUpRight, ChevronDown, Sparkles } from "lucide-react";

import { HomeBillHistory, HomeHeroActions } from "@/components/home-actions";
import { SiteHeader } from "@/components/site-header";

const FAQ_ITEMS = [
  {
    question: "Bagaimana cara hitung PB1 dan service charge restoran di SplitDulu?",
    answer:
      "SplitDulu mengikuti standar restoran Indonesia: diskon dibagikan proporsional ke tiap orang, service charge dihitung dari subtotal setelah diskon, lalu pajak persen (PB1/PPN) dihitung dari subtotal setelah diskon ditambah service charge. Kamu juga bisa memasukkan nominal Rp eksak dari struk.",
  },
  {
    question: "Apakah foto struk yang di-scan AI disimpan di server?",
    answer:
      "Tidak. Foto struk dikompres langsung di perangkatmu, lalu dikirim ke Google Gemini API dengan store: false hanya untuk membaca item dan nominalnya. SplitDulu tidak menyimpan foto struk ataupun data tagihan di server — seluruh draft dan riwayat hanya tersimpan di browser kamu.",
  },
  {
    question: "Apakah SplitDulu bisa untuk pesanan GoFood, GrabFood, atau ShopeeFood?",
    answer:
      "Bisa. Kamu tinggal unggah screenshot ringkasan pesanan di fitur AI Scan Struk atau input manual. Diskon promo, ongkir, biaya aplikasi/layanan, hingga pembulatan otomatis ikut terbagi adil.",
  },
  {
    question: "Kenapa total per orang selalu pas sampai rupiah terakhir?",
    answer:
      "SplitDulu menggunakan perhitungan bilangan bulat (largest-remainder) tanpa angka koma, sehingga tidak ada selisih Rp1–Rp100 saat tagihan dibagi. Jumlah bagian semua orang dijamin persis sama dengan Grand Total struk.",
  },
  {
    question: "Apakah SplitDulu gratis dan perlu login atau install aplikasi?",
    answer:
      "SplitDulu 100% gratis, tanpa login, dan langsung berjalan di browser HP maupun laptop. Setelah selesai dibagi, kamu bisa copy ringkasan teks atau langsung copy gambar struk PNG untuk di-paste ke grup WhatsApp.",
  },
] as const;

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function HomePage() {
  return (
    <main className="min-h-svh overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <SiteHeader />
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[1.08fr_.92fr] lg:gap-16 lg:pb-24 lg:pt-20">
        <div className="relative z-10">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-[#DCE8C9] bg-[#F0F8DF] px-4 py-2 text-[11px] font-bold tracking-[0.1em] text-[#43601E] uppercase">
            <span className="size-2 rounded-full bg-[#9FC949]" /> Bagi bill, lanjut ngobrol
          </div>
          <h1 className="max-w-[700px] text-[clamp(3.1rem,8vw,6.6rem)] leading-[1.02] font-extrabold tracking-[-0.085em]">
            Split bill{" "}
            <span className="relative inline-block whitespace-nowrap">
              <span className="relative z-10">tanpa ribet.</span>
              <span className="absolute right-[-2%] bottom-[3%] left-[-2%] h-[22%] -rotate-2 rounded-full bg-[#C8F269]" />
            </span>
          </h1>
          <p className="mt-7 max-w-[570px] text-base leading-8 font-medium text-[#687064] sm:text-lg">
            Bagi rata, hitung per item, atau foto struk langsung dibaca AI. Diskon, PB1, service, ongkir, hingga pembulatan beres sampai rupiah terakhir.
          </p>
          <HomeHeroActions />
          <p className="mt-3 text-xs font-semibold text-[#8A9586]">Gratis · Tanpa login · Langsung jalan</p>
          <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 border-t border-[#E1E7DC] pt-6 text-xs font-semibold text-[#687064]">
            <span>01&nbsp; Scan atau isi manual</span>
            <span>02&nbsp; Cek hasil &amp; kirim</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[470px] lg:max-w-none" aria-hidden="true">
          <div className="absolute -top-12 -right-12 size-64 rounded-full bg-[#DBF6A1] blur-2xl sm:size-80" />
          <div className="absolute -bottom-10 -left-10 size-36 rotate-12 rounded-[38px] bg-[#EBE7F7]" />
          <div className="relative rotate-[2deg] rounded-[32px] border border-[#E0E7D9] bg-white p-5 shadow-[0_28px_80px_rgba(24,37,20,.12)] sm:p-8">
            <div className="flex items-center justify-between border-b border-dashed border-[#DAE1D3] pb-6">
              <div>
                <div className="eyebrow text-[#8A9586]">Bill bareng</div>
                <div className="mt-2 text-xl font-extrabold tracking-[-0.05em]">Makan siang</div>
              </div>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#C8F269]">
                <Sparkles className="size-5" />
              </span>
            </div>
            <div className="space-y-4 py-7 text-sm font-semibold">
              <div className="flex justify-between">
                <span className="text-[#687064]">Malik</span>
                <span className="tabular-nums">Rp42.350</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#687064]">Fadel</span>
                <span className="tabular-nums">Rp55.150</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#687064]">Adit</span>
                <span className="tabular-nums">Rp40.000</span>
              </div>
            </div>
            <div className="rounded-[22px] bg-[#171B16] p-5 text-white">
              <div className="eyebrow text-[#C8F269]">Semua sudah kebagi</div>
              <div className="mt-2 text-[clamp(2.1rem,6vw,3rem)] font-extrabold tracking-[-0.07em] tabular-nums">Rp137.500</div>
              <div className="mt-4 flex items-center gap-2 text-xs font-medium text-[#C8D0C6]">
                Siap di-copy atau dibagikan <ArrowUpRight className="size-4" />
              </div>
            </div>
            <div className="mt-5 text-center text-[10px] font-bold tracking-[0.15em] text-[#A9B2A4] uppercase">split with SplitDulu</div>
          </div>
        </div>
      </section>

      <HomeBillHistory />

      <section aria-labelledby="faq-heading" className="mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        <div className="border-t border-[#E1E7DC] pt-9">
          <div className="eyebrow text-[#799246]">Pertanyaan umum</div>
          <h2 id="faq-heading" className="mt-2 text-2xl font-extrabold tracking-[-0.06em]">
            Tentang kalkulator split bill SplitDulu
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 font-medium text-[#687064]">
            Dirancang khusus untuk tagihan makan bareng di Indonesia — dari struk restoran dengan PB1 &amp; service charge hingga patungan pesan makanan online.
          </p>
        </div>

        <div className="mt-6 space-y-3">
          {FAQ_ITEMS.map((item) => (
            <details
              key={item.question}
              className="group rounded-[22px] border border-[#E2E8DC] bg-white px-5 py-4 transition-colors open:border-[#C7DF9B]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-extrabold tracking-[-0.02em] text-[#171B16] [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDown className="size-4 shrink-0 text-[#687064] transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 border-t border-[#EDF1E8] pt-3 text-sm leading-6 font-medium text-[#687064]">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
