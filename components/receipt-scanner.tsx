"use client";

import * as React from "react";
import { AlertTriangle, Camera, CheckCircle2, LoaderCircle, RefreshCw, Sparkles, Upload, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRupiah, formatSignedRupiah } from "@/lib/format";
import { compressReceiptImage } from "@/lib/image-compress";
import { type ReceiptReconciliation, type ScannedReceipt } from "@/lib/receipt-scan";

type ScanResultPayload = {
  receipt: ScannedReceipt;
  reconciliation: ReceiptReconciliation;
};

type ReceiptScannerProps = {
  initialExpanded?: boolean;
  onApply: (receipt: ScannedReceipt) => void;
};

export function ReceiptScanner({ initialExpanded = false, onApply }: ReceiptScannerProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = React.useState(initialExpanded);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [stage, setStage] = React.useState<"idle" | "compressing" | "scanning" | "ready" | "error">("idle");
  const [error, setError] = React.useState("");
  const [result, setResult] = React.useState<ScanResultPayload | null>(null);

  React.useEffect(() => {
    if (initialExpanded) setExpanded(true);
  }, [initialExpanded]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function resetScan() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setResult(null);
    setError("");
    setStage("idle");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function processFile(file: File) {
    setExpanded(true);
    setError("");
    setResult(null);

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextPreview = URL.createObjectURL(file);
    setPreviewUrl(nextPreview);

    try {
      setStage("compressing");
      const prepared = await compressReceiptImage(file);

      setStage("scanning");
      const body = new FormData();
      body.append("image", prepared);

      const response = await fetch("/api/scan-receipt", {
        method: "POST",
        body,
      });

      const payload = (await response.json().catch(() => null)) as
        | (ScanResultPayload & { error?: string })
        | null;

      if (!response.ok || !payload?.receipt || !payload?.reconciliation) {
        throw new Error(payload?.error || "Gagal membaca struk. Coba ulangi atau isi manual.");
      }

      setResult({ receipt: payload.receipt, reconciliation: payload.reconciliation });
      setStage("ready");
    } catch (caught: unknown) {
      setStage("error");
      setError(caught instanceof Error ? caught.message : "Gagal memproses foto struk.");
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    void processFile(selected);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    void processFile(dropped);
  }

  function handleApply() {
    if (!result) return;
    onApply(result.receipt);
    resetScan();
    setExpanded(false);
  }

  const busy = stage === "compressing" || stage === "scanning";

  return (
    <Card className="border-[#D4E7B3] bg-[#F7FBF0]">
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#C8F269] text-[#171B16]">
              <Sparkles className="size-5" />
            </span>
            <div>
              <div className="eyebrow text-[#52772C]">AI Scan Struk</div>
              <h2 className="mt-0.5 text-base font-extrabold tracking-[-0.04em]">Malas ketik? Foto struk aja.</h2>
              <p className="mt-0.5 text-xs font-medium text-[#687064]">Baca item, diskon, PB1, service, ongkir, &amp; pembulatan otomatis dengan Gemini AI.</p>
            </div>
          </div>
          {!expanded ? (
            <Button type="button" variant="lime" size="sm" onClick={() => { setExpanded(true); window.setTimeout(() => inputRef.current?.click(), 50); }}>
              <Camera className="size-4" /> Scan struk
            </Button>
          ) : (
            <Button type="button" variant="ghost" size="icon" aria-label="Tutup panel scan struk" onClick={() => { resetScan(); setExpanded(false); }}>
              <X className="size-4" />
            </Button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          aria-label="Unggah foto struk"
          className="hidden"
          onChange={handleFileChange}
        />

        {expanded && (
          <div className="mt-4 space-y-4 border-t border-[#DCE8C9] pt-4">
            {stage === "idle" && (
              <div
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
                className="flex flex-col items-center justify-center rounded-[20px] border-2 border-dashed border-[#C7DC9D] bg-white/80 px-5 py-7 text-center"
              >
                <Upload className="size-7 text-[#52772C]" />
                <p className="mt-3 text-sm font-extrabold text-[#171B16]">Pilih foto struk atau screenshot GoFood/GrabFood</p>
                <p className="mt-1 text-xs font-medium text-[#687064]">Format JPG, PNG, atau WebP. Gambar dikompres otomatis di perangkatmu dan tidak disimpan di server.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button type="button" variant="lime" size="sm" onClick={() => inputRef.current?.click()}>
                    <Camera className="size-4" /> Pilih / Foto struk
                  </Button>
                </div>
              </div>
            )}

            {busy && (
              <div role="status" className="flex flex-col items-center justify-center rounded-[20px] border border-[#DCE8C9] bg-white px-5 py-8 text-center">
                <LoaderCircle className="size-7 animate-spin text-[#52772C]" />
                <p className="mt-3 text-sm font-extrabold text-[#171B16]">
                  {stage === "compressing" ? "Mengompres foto struk..." : "Membaca item & biaya..."}
                </p>
                <p className="mt-1 text-xs font-medium text-[#687064]">Biasanya selesai dalam 3–8 detik.</p>
              </div>
            )}

            {stage === "error" && (
              <div role="alert" className="rounded-[20px] border border-[#F0C8C4] bg-[#FFF1EF] p-4">
                <div className="flex items-start gap-2.5 text-xs font-semibold text-[#A63127]">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
                    <RefreshCw className="size-3.5" /> Coba foto lain
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => { resetScan(); setExpanded(false); }}>
                    Lanjut isi manual
                  </Button>
                </div>
              </div>
            )}

            {stage === "ready" && result && (
              <div className="space-y-4 rounded-[20px] border border-[#D4E7B3] bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="eyebrow text-[#52772C]">Hasil pembacaan AI</div>
                    <h3 className="mt-1 text-lg font-extrabold tracking-[-0.04em]">
                      {result.receipt.merchantName || "Struk terbaca"}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-[#687064]">
                      {result.receipt.items.length} pesanan · Total terbaca {formatRupiah(result.reconciliation.computedTotal)}
                    </p>
                  </div>
                  {previewUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt="Pratinjau foto struk"
                      className="h-16 w-16 rounded-xl border border-[#E5E9DF] object-cover"
                    />
                  )}
                </div>

                <div className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold ${result.reconciliation.status === "matched"
                    ? "bg-[#EEF9DE] text-[#4C8126]"
                    : result.reconciliation.status === "mismatch"
                      ? "bg-[#FFF8E6] text-[#8A5A10]"
                      : "bg-[#F4F6F0] text-[#687064]"
                  }`}>
                  {result.reconciliation.status === "matched" ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  )}
                  <span>
                    {result.reconciliation.status === "matched" && result.receipt.grandTotal !== null
                      ? `Angka item & biaya cocok 100% dengan Grand Total struk (${formatRupiah(result.receipt.grandTotal)}).`
                      : result.reconciliation.status === "mismatch" && result.receipt.grandTotal !== null && result.reconciliation.difference !== null
                        ? `Ada selisih ${formatSignedRupiah(result.reconciliation.difference)} dibanding Grand Total struk (${formatRupiah(result.receipt.grandTotal)}). Kamu bisa cek & sesuaikan setelah dimasukkan.`
                        : "Grand Total di struk tidak terlihat jelas. Pastikan item & biaya sudah sesuai sebelum lanjut."}
                  </span>
                </div>

                {result.receipt.warnings.length > 0 && (
                  <ul className="space-y-1 rounded-xl bg-[#FFF8E6] px-3.5 py-2.5 text-xs font-medium text-[#8A5A10]">
                    {result.receipt.warnings.map((warning) => <li key={warning}>• {warning}</li>)}
                  </ul>
                )}

                <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-[#E5E9DF] bg-[#FBFCF9] p-3 text-xs">
                  {result.receipt.items.map((item, idx) => (
                    <div key={`${item.name}-${idx}`} className="flex items-start justify-between gap-3">
                      <span className="min-w-0 font-semibold text-[#171B16]">
                        {item.quantity > 1 ? `${item.quantity}× ` : ""}{item.name}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-[#485144]">{formatRupiah(item.unitPrice * item.quantity)}</span>
                    </div>
                  ))}
                  <div className="space-y-1 border-t border-dashed border-[#DDE4D6] pt-2 text-[11px] font-semibold text-[#687064]">
                    {result.receipt.discount > 0 && <div className="flex justify-between"><span>Diskon</span><span className="tabular-nums">−{formatRupiah(result.receipt.discount)}</span></div>}
                    {result.receipt.serviceCharge > 0 && <div className="flex justify-between"><span>Service</span><span className="tabular-nums">{formatRupiah(result.receipt.serviceCharge)}</span></div>}
                    {result.receipt.tax > 0 && <div className="flex justify-between"><span>Pajak</span><span className="tabular-nums">{formatRupiah(result.receipt.tax)}</span></div>}
                    {result.reconciliation.extraFeeTotal > 0 && (
                      <div className="flex justify-between">
                        <span>{result.receipt.extraFees.map((f) => f.label).join(" + ")}</span>
                        <span className="tabular-nums">{formatRupiah(result.reconciliation.extraFeeTotal)}</span>
                      </div>
                    )}
                    {result.receipt.rounding !== 0 && <div className="flex justify-between"><span>Pembulatan</span><span className="tabular-nums">{formatSignedRupiah(result.receipt.rounding)}</span></div>}
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button type="button" variant="lime" className="flex-1" onClick={handleApply}>
                    Masukkan ke Bill ({result.receipt.items.length} item)
                  </Button>
                  <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
                    <RefreshCw className="size-4" /> Scan ulang
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
