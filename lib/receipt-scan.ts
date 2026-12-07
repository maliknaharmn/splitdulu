import {
  MAX_ITEMS,
  MAX_MONEY,
  MAX_ROUNDING,
  MAX_SUBTOTAL,
  type BillDraft,
  type BillItem,
} from "./bill";

export type ScannedReceiptItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type ScannedExtraFee = {
  label: string;
  amount: number;
};

export type ScannedReceipt = {
  isReceipt: boolean;
  merchantName: string;
  items: ScannedReceiptItem[];
  subtotal: number | null;
  discount: number;
  serviceCharge: number;
  tax: number;
  extraFees: ScannedExtraFee[];
  rounding: number;
  grandTotal: number | null;
  warnings: string[];
};

export type ReceiptReconciliation = {
  computedSubtotal: number;
  extraFeeTotal: number;
  computedTotal: number;
  difference: number | null;
  status: "matched" | "mismatch" | "unknown";
};

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export const RECEIPT_SCAN_SYSTEM_INSTRUCTION = [
  "Kamu adalah asisten ekstraksi struk belanja dan restoran Indonesia (mata uang Rupiah / IDR).",
  "Tugasmu membaca foto struk kasir, kafe, restoran, atau screenshot pesanan GoFood/GrabFood/ShopeeFood lalu mengembalikan JSON yang persis sesuai schema.",
  "Aturan ketat mata uang Rupiah (IDR):",
  "1. Di Indonesia titik '.' adalah pemisah ribuan (contoh: 25.000 = 25000, bukan 25). Abaikan ',00' atau '.00' di belakang jika jelas sen nol.",
  "2. Semua nominal uang wajib bilangan bulat Rupiah (integer).",
  "3. Jangan masukkan Subtotal, Diskon, Voucher, Service Charge, PB1/PPN/Tax, Ongkir, Biaya Layanan/Kemasan, Rounding, Pembayaran (QRIS/Cash/Debit), atau Kembalian ke dalam array `items`.",
  "4. Jika ada baris modifier gratis seperti 'Less Ice' atau 'No Sugar' (harga 0), jangan jadikan item terpisah. Jika modifier berbayar (+Rp3.000), gabungkan ke harga item induk atau jadikan item sendiri.",
  "5. Banyak struk hanya menulis total baris (contoh: '2x Kopi Susu  50.000'). Isi `quantity = 2`, `lineTotal = 50000`, dan `unitPrice = 25000`.",
  "6. `discount` selalu bilangan bulat POSITIF (meski di struk tertulis -22.600).",
  "7. `rounding` boleh NEGATIF atau POSITIF sesuai tanda di struk (contoh: Pembulatan -82 -> -82; Rounding +18 -> 18).",
  "8. Masukkan ongkir, biaya aplikasi, biaya platform, atau biaya kemasan ke array `extraFees`.",
  "9. Jika gambar bukan struk/tagihan atau terlalu buram untuk dibaca, set `isReceipt = false` dan jelaskan singkat di `warnings` dalam Bahasa Indonesia.",
].join("\n");

export const RECEIPT_SCAN_USER_PROMPT =
  "Baca struk ini dengan teliti dan ekstrak seluruh item pesanan, diskon, service charge, pajak (PB1/PPN), biaya lain (ongkir/aplikasi/kemasan), pembulatan, serta grand total ke format JSON.";

export const RECEIPT_SCAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    isReceipt: {
      type: "boolean",
      description: "true jika gambar berisi struk, bill restoran, atau ringkasan pesanan makanan/belanja.",
    },
    merchantName: {
      type: "string",
      description: "Nama restoran, kafe, toko, atau merchant (kosongkan jika tidak terlihat).",
    },
    items: {
      type: "array",
      description: "Daftar menu atau barang yang dibeli (tidak termasuk subtotal, diskon, pajak, service, ongkir, rounding, pembayaran).",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", description: "Nama item/menu singkat dan jelas." },
          quantity: { type: "integer", description: "Jumlah item (minimal 1)." },
          unitPrice: { type: "integer", description: "Harga per 1 unit dalam Rupiah bulat." },
          lineTotal: { type: "integer", description: "Total harga baris (quantity * unitPrice) dalam Rupiah bulat." },
        },
        required: ["name", "quantity", "unitPrice", "lineTotal"],
      },
    },
    subtotal: {
      type: ["integer", "null"],
      description: "Subtotal sebelum diskon/pajak/service jika tercantum di struk, selain itu null.",
    },
    discount: {
      type: "integer",
      description: "Total potongan diskon/promo/voucher sebagai bilangan bulat positif (>= 0).",
    },
    serviceCharge: {
      type: "integer",
      description: "Total service charge / SC dalam Rupiah bulat (>= 0).",
    },
    tax: {
      type: "integer",
      description: "Total pajak PB1 / PPN / Tax / VAT dalam Rupiah bulat (>= 0).",
    },
    extraFees: {
      type: "array",
      description: "Biaya tambahan lain di luar service & pajak (ongkir, delivery fee, biaya layanan/aplikasi, kemasan).",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string", description: "Nama biaya tambahan, misal Ongkir atau Biaya Layanan." },
          amount: { type: "integer", description: "Nominal biaya dalam Rupiah bulat (>= 0)." },
        },
        required: ["label", "amount"],
      },
    },
    rounding: {
      type: "integer",
      description: "Pembulatan kasir dalam Rupiah bulat (bisa negatif, 0, atau positif).",
    },
    grandTotal: {
      type: ["integer", "null"],
      description: "Total akhir yang dibayar sesuai cetakan struk, atau null jika tidak terbaca.",
    },
    warnings: {
      type: "array",
      description: "Catatan singkat Bahasa Indonesia jika ada bagian buram, terpotong, atau meragukan.",
      items: { type: "string" },
    },
  },
  required: [
    "isReceipt",
    "merchantName",
    "items",
    "subtotal",
    "discount",
    "serviceCharge",
    "tax",
    "extraFees",
    "rounding",
    "grandTotal",
    "warnings",
  ],
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim() !== "") {
    const cleaned = value.trim().replace(/^rp\s*/i, "").replace(/\./g, "").replace(/,00$/, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return null;
}

function clampNonNegative(value: unknown, max = MAX_MONEY): number {
  const num = toFiniteInt(value);
  if (num === null) return 0;
  return Math.min(max, Math.max(0, Math.abs(num)));
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function normalizeScannedReceipt(raw: unknown): ScannedReceipt {
  if (!isRecord(raw)) {
    return {
      isReceipt: false,
      merchantName: "",
      items: [],
      subtotal: null,
      discount: 0,
      serviceCharge: 0,
      tax: 0,
      extraFees: [],
      rounding: 0,
      grandTotal: null,
      warnings: ["Respons AI tidak dapat dibaca. Coba foto ulang struk dengan pencahayaan lebih jelas."],
    };
  }

  const warnings: string[] = Array.isArray(raw.warnings)
    ? raw.warnings.map((entry) => cleanText(entry, 160)).filter(Boolean).slice(0, 5)
    : [];

  const merchantName = cleanText(raw.merchantName, 60);
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: ScannedReceiptItem[] = [];

  for (const entry of rawItems) {
    if (items.length >= MAX_ITEMS) {
      warnings.push(`Struk memiliki lebih dari ${MAX_ITEMS} item; hanya ${MAX_ITEMS} item pertama yang dimasukkan.`);
      break;
    }
    if (!isRecord(entry)) continue;
    const baseName = cleanText(entry.name, 60);
    if (!baseName) continue;

    let quantity = toFiniteInt(entry.quantity) ?? 1;
    quantity = Math.min(99, Math.max(1, quantity));

    const parsedUnit = toFiniteInt(entry.unitPrice);
    const parsedLine = toFiniteInt(entry.lineTotal);
    const safeUnit = parsedUnit !== null && parsedUnit >= 0 ? Math.min(MAX_MONEY, parsedUnit) : null;
    const safeLine = parsedLine !== null && parsedLine >= 0 ? Math.min(MAX_SUBTOTAL, parsedLine) : null;

    let finalName = baseName;
    let finalQty = quantity;
    let finalUnitPrice = 0;
    let finalLineTotal = 0;

    if (safeLine !== null && safeLine > 0) {
      if (safeUnit !== null && safeUnit * quantity === safeLine) {
        finalUnitPrice = safeUnit;
        finalLineTotal = safeLine;
      } else if (safeLine % quantity === 0 && safeLine / quantity <= MAX_MONEY) {
        finalUnitPrice = safeLine / quantity;
        finalLineTotal = safeLine;
      } else if (safeLine <= MAX_MONEY) {
        // Keep exact line total without losing rupiah when a bundle price does not divide evenly by quantity.
        finalName = quantity > 1 ? cleanText(`${baseName} (×${quantity})`, 60) : baseName;
        finalQty = 1;
        finalUnitPrice = safeLine;
        finalLineTotal = safeLine;
      } else if (safeUnit !== null) {
        finalUnitPrice = safeUnit;
        finalLineTotal = safeUnit * quantity;
      }
    } else if (safeUnit !== null) {
      finalUnitPrice = safeUnit;
      finalLineTotal = safeUnit * quantity;
    }

    items.push({
      name: finalName,
      quantity: finalQty,
      unitPrice: finalUnitPrice,
      lineTotal: finalLineTotal,
    });
  }

  const rawExtraFees = Array.isArray(raw.extraFees) ? raw.extraFees : [];
  const extraFees: ScannedExtraFee[] = [];
  for (const fee of rawExtraFees) {
    if (!isRecord(fee)) continue;
    const amount = clampNonNegative(fee.amount);
    if (amount === 0) continue;
    extraFees.push({
      label: cleanText(fee.label, 40) || "Biaya lain",
      amount,
    });
  }

  const parsedSubtotal = raw.subtotal === null ? null : toFiniteInt(raw.subtotal);
  const subtotal = parsedSubtotal !== null && parsedSubtotal >= 0 ? Math.min(MAX_SUBTOTAL, parsedSubtotal) : null;

  const parsedGrandTotal = raw.grandTotal === null ? null : toFiniteInt(raw.grandTotal);
  const grandTotal = parsedGrandTotal !== null && parsedGrandTotal >= 0 ? Math.min(MAX_SUBTOTAL, parsedGrandTotal) : null;

  const rawRounding = toFiniteInt(raw.rounding) ?? 0;
  const rounding = Math.max(-MAX_ROUNDING, Math.min(MAX_ROUNDING, rawRounding));

  const isReceipt = raw.isReceipt === true && (items.length > 0 || grandTotal !== null);

  return {
    isReceipt,
    merchantName,
    items,
    subtotal,
    discount: clampNonNegative(raw.discount),
    serviceCharge: clampNonNegative(raw.serviceCharge),
    tax: clampNonNegative(raw.tax),
    extraFees,
    rounding,
    grandTotal,
    warnings: [...new Set(warnings)],
  };
}

export function reconcileScannedReceipt(receipt: ScannedReceipt): ReceiptReconciliation {
  const computedSubtotal = receipt.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const extraFeeTotal = receipt.extraFees.reduce((sum, fee) => sum + fee.amount, 0);
  const effectiveDiscount = Math.min(receipt.discount, computedSubtotal);
  const computedTotal = computedSubtotal - effectiveDiscount + receipt.serviceCharge + receipt.tax + extraFeeTotal + receipt.rounding;

  if (receipt.grandTotal === null) {
    return {
      computedSubtotal,
      extraFeeTotal,
      computedTotal,
      difference: null,
      status: "unknown",
    };
  }

  const difference = computedTotal - receipt.grandTotal;
  return {
    computedSubtotal,
    extraFeeTotal,
    computedTotal,
    difference,
    status: difference === 0 ? "matched" : "mismatch",
  };
}

export function applyScannedReceiptToBill(
  current: BillDraft,
  receipt: ScannedReceipt,
  createId: () => string = () => crypto.randomUUID(),
): BillDraft {
  const reconciliation = reconcileScannedReceipt(receipt);
  const extraFeeLabel = receipt.extraFees.length > 0
    ? receipt.extraFees.map((fee) => fee.label).join(" + ").slice(0, 40)
    : "Ongkir / Biaya lain";

  const items: BillItem[] = receipt.items.map((item) => ({
    id: createId(),
    name: item.name,
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    shares: {},
  }));

  return {
    ...current,
    title: receipt.merchantName || current.title,
    mode: "itemized",
    items,
    discount: { kind: "amount", value: Math.min(receipt.discount, reconciliation.computedSubtotal) },
    service: { kind: "amount", value: receipt.serviceCharge },
    tax: { kind: "amount", value: receipt.tax },
    extraFee: {
      label: extraFeeLabel,
      amount: Math.min(MAX_MONEY, reconciliation.extraFeeTotal),
      splitBy: "equal",
    },
    rounding: receipt.rounding,
    receiptTotal: receipt.grandTotal,
    updatedAt: new Date().toISOString(),
  };
}
