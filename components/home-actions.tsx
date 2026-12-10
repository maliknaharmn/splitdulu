"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Camera, Clock3, FilePenLine, LockKeyhole, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { billTitle, calculateBill, hasDraftActivity } from "@/lib/bill";
import { formatDate, formatRupiah } from "@/lib/format";
import { useBill } from "@/providers/bill-provider";

export function HomeHeroActions() {
  const router = useRouter();
  const { startNewBill } = useBill();

  function begin() {
    startNewBill();
    router.push("/split");
  }

  function beginScan() {
    startNewBill("itemized");
    router.push("/split?scan=1");
  }

  return (
    <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <Button size="lg" className="w-full sm:w-auto" onClick={begin}>
        Mulai Split <ArrowRight className="size-4" />
      </Button>
      <Button size="lg" variant="lime" className="w-full sm:w-auto" onClick={beginScan}>
        <Camera className="size-4" /> Scan Struk (AI)
      </Button>
    </div>
  );
}

export function HomeBillHistory() {
  const router = useRouter();
  const { bill, recent, hydrated, storageError, loadRecent, removeRecent, clearRecent } = useBill();
  const hasActiveDraft = hydrated && hasDraftActivity(bill);
  const draftTotal = hasActiveDraft ? calculateBill(bill).total : 0;

  return (
    <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
      {hasActiveDraft && (
        <div className="mb-8 flex flex-col justify-between gap-4 rounded-[24px] border border-[#D4E7B3] bg-[#F3F9E9] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#C8F269] text-[#171B16]">
              <FilePenLine className="size-5" />
            </span>
            <div>
              <div className="eyebrow text-[#52772C]">Draft berjalan</div>
              <div className="mt-1 text-base font-extrabold tracking-[-0.04em]">{billTitle(bill)}</div>
              <div className="mt-0.5 text-xs font-medium text-[#687064]">
                {bill.participants.length} orang{draftTotal > 0 ? ` · ${formatRupiah(draftTotal)}` : ""} · diperbarui {formatDate(bill.updatedAt)}
              </div>
            </div>
          </div>
          <Button type="button" size="sm" onClick={() => router.push("/split")}>
            Lanjutkan draft <ArrowRight className="size-3.5" />
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#E1E7DC] pt-9">
        <div>
          <div className="eyebrow text-[#799246]">Lanjutkan</div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.06em]">Bill terbaru</h2>
        </div>
        {recent.length > 0 && (
          <button
            type="button"
            className="text-xs font-bold text-[#687064] underline underline-offset-4 hover:text-[#171B16]"
            onClick={clearRecent}
          >
            Hapus semua riwayat
          </button>
        )}
      </div>
      {storageError && (
        <p role="status" className="mt-5 rounded-xl bg-[#FFF1EF] px-4 py-3 text-sm font-semibold text-[#A63127]">
          {storageError}
        </p>
      )}
      {hydrated && recent.length > 0 ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recent.map((entry) => (
            <Card key={entry.id} className="group relative h-full transition-transform hover:-translate-y-1 hover:border-[#BDD98F]">
              <CardContent className="flex h-full flex-col">
                <div className="flex items-start justify-between gap-2">
                  <Clock3 className="size-4 text-[#8AA174]" />
                  <button
                    type="button"
                    aria-label={`Hapus riwayat ${billTitle(entry)}`}
                    title="Hapus dari riwayat"
                    onClick={() => removeRecent(entry.id)}
                    className="rounded-lg p-1.5 text-[#8A9586] transition-colors hover:bg-[#FFF1EF] hover:text-[#A63127]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  className="mt-4 flex flex-1 flex-col text-left"
                  onClick={() => {
                    loadRecent(entry.id);
                    router.push("/result");
                  }}
                >
                  <div className="truncate text-lg font-extrabold tracking-[-0.05em]">{billTitle(entry)}</div>
                  <div className="mt-1 text-xs font-medium text-[#8A9586]">
                    {formatDate(entry.updatedAt)} · {entry.participants.length} orang
                  </div>
                  <div className="mt-5 flex items-center justify-between text-xl font-extrabold tracking-[-0.05em] tabular-nums">
                    <span>{formatRupiah(calculateBill(entry).total)}</span>
                    <ArrowUpRight className="size-4 text-[#687064]" />
                  </div>
                </button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="mt-5 flex items-center gap-3 rounded-[22px] border border-dashed border-[#D6DFCF] bg-white/50 p-5 text-sm font-medium text-[#687064]">
          <LockKeyhole className="size-5 shrink-0 text-[#8AA174]" />{" "}
          {hydrated ? "Belum ada bill tersimpan. Hasil pertamamu akan muncul di sini." : "Memuat bill dari browser ini..."}
        </div>
      )}
      <p className="mt-4 text-xs font-medium text-[#8A9586]">
        Bill tersimpan hanya di browser ini. Hapus data browser berarti riwayat ikut terhapus.
      </p>
    </section>
  );
}
