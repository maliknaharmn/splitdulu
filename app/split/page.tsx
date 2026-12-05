"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleAlert, Minus, Plus, Trash2, UsersRound } from "lucide-react";

import { MoneyInput, PercentInput, SignedMoneyInput } from "@/components/money-input";
import { ReceiptScanner } from "@/components/receipt-scanner";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  calculateBill,
  itemOwnerIds,
  MAX_ITEMS,
  MAX_PARTICIPANTS,
  MAX_ROUNDING,
  MAX_SHARE_WEIGHT,
  resolvedParticipantName,
  type BillDraft,
  type BillItem,
  type Charge,
  type PayerMode,
  type ValidationError,
} from "@/lib/bill";
import { formatRupiah, formatSignedRupiah } from "@/lib/format";
import { advanceOnEnter } from "@/lib/keyboard";
import { applyScannedReceiptToBill, type ScannedReceipt } from "@/lib/receipt-scan";
import { useBill } from "@/providers/bill-provider";

function SectionHeading({ number, title, description }: { number: string; title: string; description?: string }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#E9F6D0] text-xs font-extrabold text-[#52772C]">{number}</span>
      <div><h2 className="text-lg font-extrabold tracking-[-0.045em]">{title}</h2>{description && <p className="mt-1 text-xs leading-5 font-medium text-[#8A9586]">{description}</p>}</div>
    </div>
  );
}

function FieldErrors({ errors, fields, itemId }: { errors: ValidationError[]; fields: string[]; itemId?: string }) {
  const messages = [...new Set(
    errors
      .filter((error) => fields.includes(error.field) && (itemId === undefined ? !error.itemId : error.itemId === itemId))
      .map((error) => error.message),
  )];
  if (!messages.length) return null;
  return (
    <div className="mt-3 space-y-1" role="alert">
      {messages.map((message) => (
        <p key={message} className="flex items-start gap-1.5 text-xs font-semibold text-[#B13A30]">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" />{message}
        </p>
      ))}
    </div>
  );
}

function ChargeField({ label, charge, onChange, id }: { label: string; charge: Charge; onChange: (charge: Charge) => void; id: string }) {
  return (
    <div>
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="grid grid-cols-[minmax(0,1fr)_86px] gap-2">
        {charge.kind === "amount"
          ? <MoneyInput id={id} value={charge.value} onValueChange={(value) => onChange({ ...charge, value: value ?? 0 })} aria-label={`${label} nominal`} />
          : <PercentInput id={id} value={charge.value} onValueChange={(value) => onChange({ ...charge, value })} aria-label={`${label} persen`} />}
        <select
          data-enter-skip
          aria-label={`Satuan ${label}`}
          value={charge.kind}
          onChange={(event) => onChange({ kind: event.target.value as Charge["kind"], value: 0 })}
          className="h-12 rounded-[14px] border border-[#DDE4D6] bg-white px-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-[#98C23E]"
        >
          <option value="percent">%</option><option value="amount">Rp</option>
        </select>
      </div>
    </div>
  );
}

export default function SplitPage() {
  const router = useRouter();
  const { bill, hydrated, storageError, updateBill, saveCurrentToRecent } = useBill();
  const result = React.useMemo(() => calculateBill(bill), [bill]);
  const participantInputs = React.useRef(new Map<string, HTMLInputElement>());
  const pendingParticipantFocus = React.useRef<string | null>(null);
  const pendingItemFocus = React.useRef<string | null>(null);
  const [showExtras, setShowExtras] = React.useState(false);
  const [scanExpanded, setScanExpanded] = React.useState(false);
  const [scanNotice, setScanNotice] = React.useState("");

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("scan") === "1") setScanExpanded(true);
  }, []);

  const extrasOpen = showExtras || bill.extraFee.amount > 0 || bill.rounding !== 0;
  const personLabel = (index: number) => resolvedParticipantName(bill.participants[index], index);
  const setBill = (updater: (current: BillDraft) => BillDraft) => updateBill(updater);

  React.useLayoutEffect(() => {
    const id = pendingParticipantFocus.current;
    if (id && participantInputs.current.get(id)) {
      participantInputs.current.get(id)?.focus();
      pendingParticipantFocus.current = null;
    }
  }, [bill.participants]);

  React.useLayoutEffect(() => {
    const id = pendingItemFocus.current;
    if (id) {
      document.getElementById(`item-name-${id}`)?.focus();
      pendingItemFocus.current = null;
    }
  }, [bill.items]);

  function addParticipant(focusNew = false) {
    if (bill.participants.length >= MAX_PARTICIPANTS) return;
    const id = crypto.randomUUID();
    if (focusNew) pendingParticipantFocus.current = id;
    setBill((current) => ({
      ...current,
      participants: [...current.participants, { id, name: "", quickAmount: 0, paidAmount: 0 }],
    }));
  }

  function removeParticipant(id: string) {
    if (bill.participants.length <= 2) return;
    setBill((current) => ({
      ...current,
      participants: current.participants.filter((person) => person.id !== id),
      items: current.items.map((item) => {
        const nextShares = { ...item.shares };
        delete nextShares[id];
        return { ...item, shares: nextShares };
      }),
      payerId: current.payerId === id ? null : current.payerId,
    }));
  }

  function updateItem(id: string, updater: (item: BillItem) => BillItem) {
    setBill((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? updater(item) : item)) }));
  }

  function addItem() {
    if (bill.items.length >= MAX_ITEMS) return;
    const id = crypto.randomUUID();
    pendingItemFocus.current = id;
    setBill((current) => ({
      ...current,
      items: [...current.items, { id, name: "", unitPrice: 0, quantity: 1, shares: {} }],
    }));
  }

  function toggleItemPerson(itemId: string, personId: string) {
    updateItem(itemId, (current) => {
      const nextShares = { ...current.shares };
      if (nextShares[personId]) {
        delete nextShares[personId];
      } else {
        nextShares[personId] = 1;
      }
      return { ...current, shares: nextShares };
    });
  }

  function adjustItemPersonWeight(itemId: string, personId: string, delta: number) {
    updateItem(itemId, (current) => {
      const nextShares = { ...current.shares };
      const next = (nextShares[personId] ?? 0) + delta;
      if (next <= 0) delete nextShares[personId];
      else nextShares[personId] = Math.min(MAX_SHARE_WEIGHT, next);
      return { ...current, shares: nextShares };
    });
  }

  function toggleAllItemPeople(item: BillItem) {
    const owners = itemOwnerIds(item);
    const allSelected = owners.length === bill.participants.length;
    updateItem(item.id, (current) => ({
      ...current,
      shares: allSelected
        ? {}
        : Object.fromEntries(bill.participants.map((person) => [person.id, 1])),
    }));
  }

  function setPayerMode(mode: PayerMode) {
    setBill((current) => {
      if (mode === "single") {
        return {
          ...current,
          payerMode: "single",
          payerId: current.payerId ?? current.participants[0]?.id ?? null,
        };
      }
      return { ...current, payerMode: mode };
    });
  }

  function assignRemainingPayment(personId: string) {
    const othersPaid = bill.participants
      .filter((person) => person.id !== personId)
      .reduce((sum, person) => sum + person.paidAmount, 0);
    const remaining = Math.max(0, result.total - othersPaid);
    setBill((current) => ({
      ...current,
      participants: current.participants.map((person) => (person.id === personId ? { ...person, paidAmount: remaining } : person)),
    }));
  }

  function applyReceiptRounding() {
    if (result.checks.receiptDifference === null) return;
    const neededRounding = bill.rounding - result.checks.receiptDifference;
    if (Math.abs(neededRounding) > MAX_ROUNDING) return;
    setBill((current) => ({ ...current, rounding: neededRounding }));
    setShowExtras(true);
  }

  function applyScannedReceipt(scanned: ScannedReceipt) {
    setBill((current) => applyScannedReceiptToBill(current, scanned));
    setScanNotice(`${scanned.items.length} item dari struk sudah masuk. Tinggal tap siapa yang pesan tiap item di bawah.`);
  }

  function showResult() {
    if (!result.canProceed) return;
    saveCurrentToRecent();
    router.push("/result");
  }

  const showTaxBasisToggle = result.service > 0 && bill.tax.kind === "percent" && bill.tax.value > 0;
  const equalPerPerson = bill.mode === "equal" && bill.equalSubtotal > 0 && result.people.length > 0
    ? result.people[0].gross
    : 0;

  return (
    <main className="min-h-svh pb-36" onKeyDown={advanceOnEnter}>
      <SiteHeader step="01 / 02 · Input bill" />
      <div className="mx-auto max-w-[740px] px-5 pt-5 sm:px-8 sm:pt-10">
        <button type="button" className="mb-7 inline-flex items-center gap-2 text-xs font-bold text-[#687064] hover:text-[#171B16]" onClick={() => router.push("/")}><ArrowLeft className="size-4" /> Kembali ke beranda</button>
        <div className="mb-8">
          <div className="eyebrow text-[#70963C]">Satu bill, beres bareng</div>
          <h1 className="mt-3 text-[clamp(2.3rem,7vw,3.7rem)] leading-[1.08] font-extrabold tracking-[-0.075em]">Bagi tagihannya.</h1>
          <p className="mt-3 text-sm leading-6 font-medium text-[#687064]">Isi yang kamu tahu dulu. Angkanya langsung ikut berubah sampai rupiah terakhir.</p>
          <p className="mt-2 text-xs leading-5 font-medium text-[#8A9586]">Enter untuk lanjut antar-isian. Tab untuk pilihan dan tombol.</p>
        </div>
        {storageError && <p role="status" className="mb-5 rounded-xl bg-[#FFF1EF] px-4 py-3 text-xs font-semibold text-[#A63127]">{storageError}</p>}

        <div className="space-y-5">
          <ReceiptScanner initialExpanded={scanExpanded} onApply={applyScannedReceipt} />
          {scanNotice && (
            <p role="status" className="rounded-xl border border-[#CFE4A8] bg-[#EEF9DE] px-4 py-3 text-xs font-bold text-[#4C8126]">
              {scanNotice}
            </p>
          )}

          <Card><CardContent>
            <label className="field-label" htmlFor="bill-title">Nama bill <span className="font-medium text-[#98A393]">(opsional)</span></label>
            <Input id="bill-title" value={bill.title} maxLength={60} placeholder="Contoh: Makan siang bareng" onChange={(event) => setBill((current) => ({ ...current, title: event.target.value }))} />
            <div className="mt-5">
              <div className="field-label">Cara bagi bill</div>
              <Tabs value={bill.mode} onValueChange={(mode) => setBill((current) => ({ ...current, mode: mode as BillDraft["mode"] }))}>
                <TabsList className="grid-cols-3">
                  <TabsTrigger value="equal">Bagi Rata</TabsTrigger>
                  <TabsTrigger value="quick">Nominal Cepat</TabsTrigger>
                  <TabsTrigger value="itemized">Per Item</TabsTrigger>
                </TabsList>
                <TabsContent value="equal"><p className="mt-3 text-xs leading-5 font-medium text-[#8A9586]">Cukup isi 1 angka total atau subtotal — langsung dibagi rata ke semua orang.</p></TabsContent>
                <TabsContent value="quick"><p className="mt-3 text-xs leading-5 font-medium text-[#8A9586]">Sudah tahu nominal dasar tiap orang? Subtotal dihitung otomatis tanpa perlu ketik ulang.</p></TabsContent>
                <TabsContent value="itemized"><p className="mt-3 text-xs leading-5 font-medium text-[#8A9586]">Masukkan pesanan satu per satu. Mendukung item sharing rata maupun porsi berbeda (misal 2:1).</p></TabsContent>
              </Tabs>
            </div>
          </CardContent></Card>

          <Card><CardContent>
            <SectionHeading number="01" title="Siapa aja?" description={`2–${MAX_PARTICIPANTS} orang. Nama boleh dikosongkan jika buru-buru (otomatis jadi Orang 1, Orang 2, dst.).`} />
            <div className="space-y-3">
              {bill.participants.map((person, index) => (
                <div key={person.id} className="flex items-center gap-2">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-[#EAF3DB] text-sm font-extrabold text-[#507528]">{String(index + 1).padStart(2, "0")}</span>
                  <Input
                    ref={(element) => { if (element) participantInputs.current.set(person.id, element); else participantInputs.current.delete(person.id); }}
                    aria-label={`Nama orang ${index + 1}`}
                    value={person.name}
                    maxLength={32}
                    placeholder={`Orang ${index + 1}`}
                    onChange={(event) => setBill((current) => ({
                      ...current,
                      participants: current.participants.map((entry) => (entry.id === person.id ? { ...entry, name: event.target.value } : entry)),
                    }))}
                  />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Hapus ${personLabel(index)}`} title="Hapus orang" disabled={bill.participants.length <= 2} onClick={() => removeParticipant(person.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
            <FieldErrors errors={result.errors} fields={["participants"]} />
            <Button type="button" variant="outline" className="mt-4 w-full border-dashed" disabled={bill.participants.length >= MAX_PARTICIPANTS} onClick={() => addParticipant(true)}>
              <Plus className="size-4" /> Tambah orang
            </Button>
          </CardContent></Card>

          {bill.mode === "equal" ? (
            <Card><CardContent>
              <SectionHeading number="02" title="Total tagihan" description="Nominal sebelum diskon, service, dan pajak (atau langsung total akhir jika biaya di bawah Rp0)." />
              <label className="field-label" htmlFor="equal-subtotal">Total / subtotal untuk dibagi rata</label>
              <MoneyInput id="equal-subtotal" value={bill.equalSubtotal} onValueChange={(value) => setBill((current) => ({ ...current, equalSubtotal: value ?? 0 }))} />
              {equalPerPerson > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF9DE] px-4 py-3 text-xs font-bold text-[#4C8126]">
                  <span>Dibagi rata {bill.participants.length} orang</span>
                  <span className="tabular-nums">≈ {formatRupiah(equalPerPerson)} / orang</span>
                </div>
              )}
              <FieldErrors errors={result.errors} fields={["equal"]} />
            </CardContent></Card>
          ) : bill.mode === "quick" ? (
            <Card><CardContent>
              <SectionHeading number="02" title="Nominal dasarnya" description="Isi bagian awal tiap orang sebelum diskon, service, dan pajak. Subtotal terhitung otomatis." />
              <div className="space-y-3">
                {bill.participants.map((person, index) => (
                  <div key={person.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center gap-3">
                    <label htmlFor={`quick-${person.id}`} className="truncate text-xs font-bold">{personLabel(index)}</label>
                    <MoneyInput
                      id={`quick-${person.id}`}
                      value={person.quickAmount}
                      onValueChange={(value) => setBill((current) => ({
                        ...current,
                        participants: current.participants.map((entry) => (entry.id === person.id ? { ...entry, quickAmount: value ?? 0 } : entry)),
                      }))}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-[#E5E9DF] pt-4 text-sm font-bold">
                <span>Subtotal otomatis</span>
                <span className="tabular-nums">{formatRupiah(result.subtotal)}</span>
              </div>
              <FieldErrors errors={result.errors} fields={["quick"]} />
            </CardContent></Card>
          ) : (
            <Card><CardContent>
              <SectionHeading number="02" title="Pesanannya" description="Tap nama untuk bagi rata. Untuk qty > 1, bisa atur porsi per orang (misal 2:1)." />
              <div className="space-y-4">
                {bill.items.map((item, itemIndex) => {
                  const owners = itemOwnerIds(item);
                  const allSelected = owners.length === bill.participants.length && bill.participants.length > 0;
                  const itemHasError = result.errors.some((error) => error.itemId === item.id);
                  const hasCustomWeights = Object.values(item.shares).some((weight) => weight > 1);
                  const showPortionControls = item.quantity > 1 || hasCustomWeights;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-[20px] border p-4 transition-colors ${itemHasError ? "border-[#E9B3AE] bg-[#FFF8F7]" : "border-[#E5E9DF] bg-[#FBFCF9]"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="eyebrow text-[#8A9586]">Item {String(itemIndex + 1).padStart(2, "0")}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-[#A63127] hover:bg-[#FFF1EF]"
                          aria-label={`Hapus item ${itemIndex + 1}`}
                          onClick={() => setBill((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }))}
                        >
                          <Trash2 className="size-3.5" /> Hapus
                        </Button>
                      </div>

                      <label className="field-label mt-3" htmlFor={`item-name-${item.id}`}>Nama pesanan</label>
                      <Input
                        id={`item-name-${item.id}`}
                        value={item.name}
                        maxLength={60}
                        placeholder="Contoh: Ayam geprek"
                        onChange={(event) => updateItem(item.id, (current) => ({ ...current, name: event.target.value }))}
                      />

                      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_136px] gap-3">
                        <div>
                          <label className="field-label" htmlFor={`item-price-${item.id}`}>Harga / item</label>
                          <MoneyInput id={`item-price-${item.id}`} value={item.unitPrice} onValueChange={(value) => updateItem(item.id, (current) => ({ ...current, unitPrice: value ?? 0 }))} />
                        </div>
                        <div>
                          <label className="field-label" htmlFor={`item-qty-${item.id}`}>Qty</label>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-12 w-10 shrink-0 rounded-[12px]"
                              aria-label={`Kurangi qty item ${itemIndex + 1}`}
                              disabled={item.quantity <= 1}
                              onClick={() => updateItem(item.id, (current) => ({ ...current, quantity: Math.max(1, current.quantity - 1) }))}
                            >
                              <Minus className="size-3.5" />
                            </Button>
                            <Input
                              id={`item-qty-${item.id}`}
                              type="number"
                              min={1}
                              max={99}
                              inputMode="numeric"
                              className="px-2 text-center tabular-nums"
                              value={item.quantity || ""}
                              onChange={(event) => updateItem(item.id, (current) => ({ ...current, quantity: event.target.value ? Number(event.target.value) : 0 }))}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-12 w-10 shrink-0 rounded-[12px]"
                              aria-label={`Tambah qty item ${itemIndex + 1}`}
                              disabled={item.quantity >= 99}
                              onClick={() => updateItem(item.id, (current) => ({ ...current, quantity: Math.min(99, current.quantity + 1) }))}
                            >
                              <Plus className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#485144]">Untuk siapa?</span>
                          <button
                            type="button"
                            onClick={() => toggleAllItemPeople(item)}
                            className="text-xs font-bold text-[#4C8126] underline underline-offset-4 hover:text-[#171B16]"
                          >
                            {allSelected ? "Hapus pilihan" : "Pilih semua"}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {bill.participants.map((person, index) => {
                            const weight = item.shares[person.id] ?? 0;
                            const selected = weight > 0;
                            return (
                              <div key={person.id} className="inline-flex items-center">
                                <button
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => toggleItemPerson(item.id, person.id)}
                                  className={`min-h-10 border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#739C24] ${
                                    selected && showPortionControls ? "rounded-l-full border-r-0" : "rounded-full"
                                  } ${
                                    selected
                                      ? "border-[#B4E15D] bg-[#C8F269] text-[#171B16]"
                                      : "border-[#DDE4D6] bg-white text-[#687064]"
                                  }`}
                                >
                                  {selected && <Check className="mr-1 inline size-3" />}
                                  {personLabel(index)}
                                </button>
                                {selected && showPortionControls && (
                                  <div className="inline-flex min-h-10 items-center rounded-r-full border border-[#B4E15D] bg-[#E8F8C1] px-1 text-xs font-extrabold text-[#171B16]">
                                    <button
                                      type="button"
                                      aria-label={`Kurangi porsi ${personLabel(index)} untuk item ${itemIndex + 1}`}
                                      onClick={() => adjustItemPersonWeight(item.id, person.id, -1)}
                                      className="flex size-7 items-center justify-center rounded-full hover:bg-[#C8F269]"
                                    >
                                      <Minus className="size-3" />
                                    </button>
                                    <span className="min-w-5 text-center tabular-nums">×{weight}</span>
                                    <button
                                      type="button"
                                      aria-label={`Tambah porsi ${personLabel(index)} untuk item ${itemIndex + 1}`}
                                      onClick={() => adjustItemPersonWeight(item.id, person.id, 1)}
                                      className="flex size-7 items-center justify-center rounded-full hover:bg-[#C8F269]"
                                    >
                                      <Plus className="size-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <FieldErrors errors={result.errors} fields={["items"]} itemId={item.id} />

                      <div className="mt-4 flex justify-between border-t border-dashed border-[#DDE4D6] pt-3 text-xs font-bold">
                        <span className="text-[#8A9586]">Jumlah item</span>
                        <span className="tabular-nums">{formatRupiah(item.unitPrice * item.quantity)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <FieldErrors errors={result.errors} fields={["items"]} />
              <Button type="button" data-enter-step={bill.items.length === 0 ? "" : undefined} variant="outline" className="mt-4 w-full border-dashed" disabled={bill.items.length >= MAX_ITEMS} onClick={addItem}>
                <Plus className="size-4" /> Tambah pesanan
              </Button>
              <div className="mt-5 flex items-center justify-between border-t border-[#E5E9DF] pt-4 text-sm font-bold">
                <span>Subtotal pesanan</span>
                <span className="tabular-nums">{formatRupiah(result.subtotal)}</span>
              </div>
              {bill.receiptTotal !== null && result.checks.receiptDifference !== null && (
                <div className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-bold ${
                  result.checks.receiptDifference === 0
                    ? "bg-[#EEF9DE] text-[#4C8126]"
                    : "bg-[#FFF8E6] text-[#8A5A10]"
                }`}>
                  <span>
                    {result.checks.receiptDifference === 0
                      ? `Cocok dengan total struk (${formatRupiah(bill.receiptTotal)})`
                      : `Selisih ${formatSignedRupiah(result.checks.receiptDifference)} dari total struk (${formatRupiah(bill.receiptTotal)})`}
                  </span>
                  {result.checks.receiptDifference !== 0 && Math.abs(bill.rounding - result.checks.receiptDifference) <= MAX_ROUNDING && (
                    <button type="button" onClick={applyReceiptRounding} className="underline underline-offset-4 hover:text-[#171B16]">
                      Masukkan ke pembulatan
                    </button>
                  )}
                </div>
              )}
            </CardContent></Card>
          )}

          <Card><CardContent>
            <SectionHeading number="03" title="Diskon, service & pajak" description="Semua biaya dibagi proporsional. Mendukung % maupun nominal Rp eksak dari struk." />
            <div className="grid gap-4 sm:grid-cols-2">
              <ChargeField id="discount" label="Diskon" charge={bill.discount} onChange={(discount) => setBill((current) => ({ ...current, discount }))} />
              <ChargeField id="service" label="Service" charge={bill.service} onChange={(service) => setBill((current) => ({ ...current, service }))} />
              <ChargeField id="tax" label="Pajak (PB1 / PPN)" charge={bill.tax} onChange={(tax) => setBill((current) => ({ ...current, tax }))} />
            </div>

            {showTaxBasisToggle && (
              <div className="mt-4 rounded-2xl border border-[#E5E9DF] bg-[#FBFCF9] p-3.5">
                <div className="text-xs font-bold text-[#485144]">Dasar hitung pajak persen</div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={bill.taxBasis === "after_service"}
                    onClick={() => setBill((current) => ({ ...current, taxBasis: "after_service" }))}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                      bill.taxBasis === "after_service"
                        ? "border-[#B4E15D] bg-[#EAF7D2] text-[#171B16]"
                        : "border-[#DDE4D6] bg-white text-[#687064]"
                    }`}
                  >
                    Sesudah service (PB1 resto)
                    <span className="mt-0.5 block text-[11px] font-medium text-[#687064]">Pajak dihitung dari subtotal + service</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={bill.taxBasis === "subtotal_after_discount"}
                    onClick={() => setBill((current) => ({ ...current, taxBasis: "subtotal_after_discount" }))}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                      bill.taxBasis === "subtotal_after_discount"
                        ? "border-[#B4E15D] bg-[#EAF7D2] text-[#171B16]"
                        : "border-[#DDE4D6] bg-white text-[#687064]"
                    }`}
                  >
                    Terpisah dari subtotal
                    <span className="mt-0.5 block text-[11px] font-medium text-[#687064]">Pajak &amp; service sama-sama dari subtotal</span>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4 border-t border-dashed border-[#DDE4D6] pt-4">
              <button
                type="button"
                aria-expanded={extrasOpen}
                onClick={() => setShowExtras((open) => !open)}
                className="flex w-full items-center justify-between text-xs font-bold text-[#4C8126] hover:text-[#171B16]"
              >
                <span>Biaya lain (ongkir / aplikasi) &amp; pembulatan kasir</span>
                <ChevronDown className={`size-4 transition-transform ${extrasOpen ? "rotate-180" : ""}`} />
              </button>
              {extrasOpen && (
                <div className="mt-4 space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="extra-fee-label">Nama biaya lain</label>
                      <Input
                        id="extra-fee-label"
                        value={bill.extraFee.label}
                        maxLength={40}
                        placeholder="Ongkir / Biaya aplikasi"
                        onChange={(event) => setBill((current) => ({ ...current, extraFee: { ...current.extraFee, label: event.target.value } }))}
                      />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="extra-fee-amount">Nominal biaya lain</label>
                      <MoneyInput
                        id="extra-fee-amount"
                        value={bill.extraFee.amount}
                        onValueChange={(value) => setBill((current) => ({ ...current, extraFee: { ...current.extraFee, amount: value ?? 0 } }))}
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="extra-fee-split">Cara bagi biaya lain</label>
                      <select
                        id="extra-fee-split"
                        data-enter-skip
                        value={bill.extraFee.splitBy}
                        onChange={(event) => setBill((current) => ({ ...current, extraFee: { ...current.extraFee, splitBy: event.target.value as BillDraft["extraFee"]["splitBy"] } }))}
                        className="h-12 w-full rounded-[14px] border border-[#DDE4D6] bg-white px-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-[#98C23E]"
                      >
                        <option value="equal">Bagi rata per orang</option>
                        <option value="proportional">Proporsional sesuai pesanan</option>
                      </select>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="rounding">Pembulatan kasir (±Rp)</label>
                      <SignedMoneyInput
                        id="rounding"
                        value={bill.rounding}
                        onValueChange={(value) => setBill((current) => ({ ...current, rounding: value }))}
                        placeholder="0, -82, atau +18"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <FieldErrors errors={result.errors} fields={["discount", "tax", "service", "charges", "extraFee", "rounding"]} />
          </CardContent></Card>

          <Card><CardContent>
            <SectionHeading number="04" title="Siapa yang bayar?" description="Opsional. Kosongkan jika baru mau cek bagian masing-masing sebelum bayar ke kasir." />
            <div className="grid grid-cols-3 gap-2">
              {([
                ["none", "Belum ada"],
                ["single", "1 orang"],
                ["multi", "Patungan / DP"],
              ] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={bill.payerMode === mode}
                  onClick={() => setPayerMode(mode)}
                  className={`min-h-11 rounded-[14px] border px-3 text-xs font-bold transition-colors ${
                    bill.payerMode === mode
                      ? "border-[#B4E15D] bg-[#C8F269] text-[#171B16]"
                      : "border-[#DDE4D6] bg-white text-[#687064]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {bill.payerMode === "single" && (
              <div className="relative mt-4">
                <UsersRound className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#687064]" />
                <select
                  value={bill.payerId ?? ""}
                  onChange={(event) => setBill((current) => ({ ...current, payerId: event.target.value || null }))}
                  aria-label="Siapa yang bayar"
                  className="h-12 w-full appearance-none rounded-[14px] border border-[#DDE4D6] bg-white pr-4 pl-11 text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-[#98C23E]"
                >
                  <option value="">Pilih yang bayar dulu</option>
                  {bill.participants.map((person, index) => (
                    <option key={person.id} value={person.id}>{personLabel(index)}</option>
                  ))}
                </select>
              </div>
            )}

            {bill.payerMode === "multi" && (
              <div className="mt-4 space-y-3">
                {bill.participants.map((person, index) => (
                  <div key={person.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_auto] items-center gap-2">
                    <label htmlFor={`paid-${person.id}`} className="truncate text-xs font-bold">{personLabel(index)}</label>
                    <MoneyInput
                      id={`paid-${person.id}`}
                      value={person.paidAmount}
                      onValueChange={(value) => setBill((current) => ({
                        ...current,
                        participants: current.participants.map((entry) => (entry.id === person.id ? { ...entry, paidAmount: value ?? 0 } : entry)),
                      }))}
                    />
                    <Button type="button" variant="outline" size="sm" onClick={() => assignRemainingPayment(person.id)}>Sisa</Button>
                  </div>
                ))}
                <div className={`flex flex-wrap justify-between gap-2 rounded-xl p-3 text-xs font-bold ${
                  result.checks.paidDifference === 0 && result.total > 0
                    ? "bg-[#EEF9DE] text-[#4C8126]"
                    : "bg-[#FFF1EF] text-[#B13A30]"
                }`}>
                  <span>Total dibayar {formatRupiah(result.checks.paidTotal)}</span>
                  <span>
                    {result.checks.paidDifference === 0 && result.total > 0
                      ? "Sudah pas dengan total"
                      : result.checks.paidDifference === null
                        ? "Belum lengkap"
                        : `${result.checks.paidDifference < 0 ? "Kurang" : "Lebih"} ${formatRupiah(Math.abs(result.checks.paidDifference))}`}
                  </span>
                </div>
              </div>
            )}

            {bill.payerMode !== "none" && (
              <div className="mt-4">
                <label className="field-label" htmlFor="payment-note">Catatan transfer / rekening <span className="font-medium text-[#98A393]">(opsional)</span></label>
                <Input
                  id="payment-note"
                  value={bill.paymentNote}
                  maxLength={120}
                  placeholder="Contoh: BCA 1234567 a.n. Malik / GoPay 0812xxx"
                  onChange={(event) => setBill((current) => ({ ...current, paymentNote: event.target.value }))}
                />
              </div>
            )}

            <FieldErrors errors={result.errors} fields={["payer"]} />
          </CardContent></Card>

          <Card className="border-[#D8E8BE] bg-[#F3F9E9]"><CardContent>
            <div className="flex items-center justify-between gap-3">
              <div><div className="eyebrow text-[#70963C]">Live preview</div><h2 className="mt-1 text-lg font-extrabold tracking-[-0.04em]">Bagian sementara</h2></div>
              <span className="rounded-full bg-white px-3 py-2 text-[10px] font-bold text-[#687064]">{result.canProceed ? "Siap" : "Belum final"}</span>
            </div>
            <div className="mt-4 divide-y divide-[#DDEACB]">
              {result.people.map((person) => (
                <div key={person.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0 truncate font-semibold">{person.name}</span>
                  <span className="shrink-0 font-extrabold tabular-nums">{formatRupiah(person.total)}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs leading-5 font-medium text-[#687064]">Angka ini mengikuti input langsung. Hasil bisa dibuka setelah isian valid.</p>
          </CardContent></Card>
        </div>
      </div>

      <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#DFE6D8] bg-[#F8F9F3]/95 px-5 py-3 backdrop-blur-xl sm:px-8 sm:py-4" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto flex max-w-[680px] items-center gap-4">
          <div className="min-w-0 flex-1">
            <div aria-live="polite" className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.07em] text-[#687064] uppercase">
              {result.canProceed ? <Check className="size-3.5 text-[#4C8126]" /> : <CircleAlert className="size-3.5 text-[#B13A30]" />}
              {result.canProceed ? "Perhitungan siap" : result.errors[0]?.message || "Lengkapi bill"}
            </div>
            <div className="mt-1 truncate text-xl font-extrabold tracking-[-0.06em] tabular-nums sm:text-2xl">
              {result.subtotal > 0 ? formatRupiah(result.total) : "Rp—"}
            </div>
          </div>
          <Button type="button" data-enter-step size="lg" className="shrink-0" disabled={!hydrated || !result.canProceed} onClick={showResult}>
            Lihat Hasil <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </main>
  );
}
