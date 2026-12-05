import { billTitle, extraFeeLabel, type BillCalculation, type BillDraft, type ItemShare } from "./bill";

const rupiahFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatRupiah(value: number): string {
  return value < 0 ? `−Rp${rupiahFormatter.format(Math.abs(value))}` : `Rp${rupiahFormatter.format(value)}`;
}

export function formatSignedRupiah(value: number): string {
  if (value > 0) return `+Rp${rupiahFormatter.format(value)}`;
  if (value < 0) return `−Rp${rupiahFormatter.format(Math.abs(value))}`;
  return "Rp0";
}

export function formatInputMoney(value: number | null): string {
  return value === null ? "" : rupiahFormatter.format(value);
}

export function parseRupiahInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/^rp\s*/, "").replace(/\s/g, "");
  if (!cleaned) return null;
  const shorthand = cleaned.match(/^(\d+)(?:[.,](\d{1,3}))?k$/);
  if (shorthand) {
    const fraction = (shorthand[2] || "").padEnd(3, "0");
    const value = Number(shorthand[1]) * 1_000 + Number(fraction || 0);
    return Number.isSafeInteger(value) ? value : null;
  }
  if (!/^\d[\d.]*$/.test(cleaned)) return null;
  const value = Number(cleaned.replace(/\./g, ""));
  return Number.isSafeInteger(value) ? value : null;
}

export function parseSignedRupiahInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const sign = trimmed.startsWith("-") || trimmed.startsWith("−") ? -1 : 1;
  const unsigned = trimmed.replace(/^[-−+]\s*/, "");
  const parsed = parseRupiahInput(unsigned);
  if (parsed === null) return null;
  return parsed === 0 ? 0 : sign * parsed;
}

export function parsePercentInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/%$/, "").replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(value) ? value : null;
}

export function formatPercentInput(basisPoints: number): string {
  return (basisPoints / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

export function formatDate(dateIso: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function formatItemShareNote(share: ItemShare, unitPrice?: number): string {
  const baseQty = unitPrice !== undefined ? `${share.quantity} × ${formatRupiah(unitPrice)}` : `Qty ${share.quantity}`;
  if (share.ownerCount <= 1) return baseQty;
  const isEqual = share.totalWeight === share.ownerCount && share.shareWeight === 1;
  if (isEqual) return `${baseQty} ÷ ${share.ownerCount} orang`;
  if (share.totalWeight === share.quantity) return `${share.shareWeight} dari ${share.quantity} porsi`;
  return `porsi ${share.shareWeight}/${share.totalWeight}`;
}

export function buildWhatsAppText(
  bill: BillDraft,
  result: BillCalculation,
  options?: { detailed?: boolean },
): string {
  const detailed = options?.detailed ?? false;
  const lines: string[] = [
    `*SplitDulu — ${billTitle(bill)}*`,
    `Total: *${formatRupiah(result.total)}*`,
  ];

  const metaParts: string[] = [];
  if (result.discount > 0) metaParts.push(`Diskon −${formatRupiah(result.discount)}`);
  if (result.service > 0) metaParts.push(`Service ${formatRupiah(result.service)}`);
  if (result.tax > 0) metaParts.push(`Pajak ${formatRupiah(result.tax)}`);
  if (result.extraFee > 0) metaParts.push(`${extraFeeLabel(bill)} ${formatRupiah(result.extraFee)}`);
  if (result.rounding !== 0) metaParts.push(`Pembulatan ${formatSignedRupiah(result.rounding)}`);
  if (metaParts.length > 0) lines.push(metaParts.join(" · "));

  lines.push("");

  for (const person of result.people) {
    lines.push(`• ${person.name}: *${formatRupiah(person.total)}*`);
    if (detailed && bill.mode === "itemized" && person.itemShares.length > 0) {
      for (const share of person.itemShares) {
        const item = bill.items.find((entry) => entry.id === share.itemId);
        const note = share.ownerCount > 1 ? ` (${formatItemShareNote(share, item?.unitPrice)})` : share.quantity > 1 ? ` ×${share.quantity}` : "";
        lines.push(`  - ${share.name}${note}: ${formatRupiah(share.amount)}`);
      }
    }
  }

  if (bill.payerMode === "single") {
    const payer = result.people.find((person) => person.id === bill.payerId);
    if (payer) {
      lines.push("", `Dibayar dulu oleh *${payer.name}*.`);
    }
  } else if (bill.payerMode === "multi") {
    const payers = result.people.filter((person) => person.paid > 0);
    if (payers.length > 0) {
      lines.push("", `Dibayar oleh: ${payers.map((person) => `${person.name} (${formatRupiah(person.paid)})`).join(", ")}.`);
    }
  }

  if (result.settlements.length > 0) {
    lines.push(...result.settlements.map((settlement) => `${settlement.fromName} → ${settlement.toName}: ${formatRupiah(settlement.amount)}`));
  }

  if (bill.paymentNote.trim()) {
    lines.push("", `Info transfer: ${bill.paymentNote.trim()}`);
  }

  lines.push("", "Dihitung dengan SplitDulu");

  return lines
    .filter((line, index, all) => line !== "" || (index > 0 && all[index - 1] !== ""))
    .join("\n")
    .trim();
}
