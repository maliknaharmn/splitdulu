import { extraFeeLabel, type BillCalculation, type BillDraft, type PersonBreakdown } from "./bill";
import { formatItemShareNote } from "./format";

export const FULL_FIRST_TOP = 626;
export const FULL_NO_PAYER_FIRST_TOP = 556;
export const RECEIPT_MIN_HEIGHT = 1350;
export const RECEIPT_FOOTER_SPACE = 195;
export const FULL_SECTION_HEADER = 54;
export const FULL_LINE_HEIGHT = 45;
export const FULL_SECTION_SUMMARY = 94;
export const FULL_SECTION_SUMMARY_EXTRA = 30;
export const FULL_SECTION_GAP = 18;
export const PERSONAL_FIRST_BASELINE = 670;
export const PERSONAL_LINE_HEIGHT = 44;

export type ReceiptLine = { name: string; formula: string; amount: number };
export type FullReceiptSection = {
  personIndex: number;
  top: number;
  height: number;
};
export type FullReceiptPlan = {
  sections: FullReceiptSection[];
  firstTop: number;
  hasExtraSummaryRow: boolean;
  height: number;
};
export type PersonalReceiptPlan = {
  summaryTop: number;
  summaryRowsCount: number;
  payerBoxTop: number | null;
  height: number;
};

export function receiptLines(bill: BillDraft, person: PersonBreakdown): ReceiptLine[] {
  if (bill.mode === "equal") {
    return [{ name: "Bagian rata", formula: `Subtotal ÷ ${bill.participants.length} orang`, amount: person.gross }];
  }
  if (bill.mode === "quick") {
    return [{ name: "Bagian awal", formula: "Nominal dasar sebelum biaya", amount: person.gross }];
  }
  if (person.itemShares.length === 0) {
    return [{ name: "Belum ada pesanan", formula: "Tidak ada item untuk orang ini", amount: 0 }];
  }

  return person.itemShares.map((share) => {
    const item = bill.items.find((entry) => entry.id === share.itemId);
    return {
      name: share.name,
      formula: formatItemShareNote(share, item?.unitPrice),
      amount: share.amount,
    };
  });
}

export function fullSectionHeight(lineCount: number, hasExtraSummaryRow = false): number {
  return (
    FULL_SECTION_HEADER +
    lineCount * FULL_LINE_HEIGHT +
    FULL_SECTION_SUMMARY +
    (hasExtraSummaryRow ? FULL_SECTION_SUMMARY_EXTRA : 0) +
    FULL_SECTION_GAP
  );
}

export function fullHeaderBannerLines(bill: BillDraft, result: BillCalculation): string[] {
  const lines: string[] = [];
  if (bill.payerMode === "single") {
    const payer = result.people.find((person) => person.id === bill.payerId);
    if (payer) lines.push(`Dibayar dulu oleh ${payer.name}`);
  } else if (bill.payerMode === "multi") {
    const payers = result.people.filter((person) => person.paid > 0);
    if (payers.length > 0) {
      lines.push(`Patungan oleh ${payers.map((person) => person.name).join(", ")}`);
    }
  }
  if (bill.paymentNote.trim()) {
    lines.push(`Transfer: ${bill.paymentNote.trim()}`);
  }
  return lines;
}

export function planFullReceipt(bill: BillDraft, result: BillCalculation): FullReceiptPlan {
  const bannerLines = fullHeaderBannerLines(bill, result);
  const firstTop = bannerLines.length === 0
    ? FULL_NO_PAYER_FIRST_TOP
    : bannerLines.length === 1
      ? FULL_FIRST_TOP
      : FULL_FIRST_TOP + 34;

  const hasExtraSummaryRow = result.extraFee > 0 || result.rounding !== 0;
  let top = firstTop;
  const sections = result.people.map((person, personIndex) => {
    const height = fullSectionHeight(receiptLines(bill, person).length, hasExtraSummaryRow);
    const section = { personIndex, top, height };
    top += height;
    return section;
  });

  return {
    sections,
    firstTop,
    hasExtraSummaryRow,
    height: Math.max(RECEIPT_MIN_HEIGHT, top + RECEIPT_FOOTER_SPACE),
  };
}

export function personalSummaryRows(bill: BillDraft, result: BillCalculation, person: PersonBreakdown): Array<{ label: string; value: number; signed?: boolean }> {
  const rows: Array<{ label: string; value: number; signed?: boolean }> = [
    { label: "Subtotal", value: person.gross },
    { label: "Diskon", value: -person.discount },
    { label: "Service", value: person.service },
    { label: "Pajak", value: person.tax },
  ];
  if (result.extraFee > 0) rows.push({ label: extraFeeLabel(bill), value: person.extraFee });
  if (result.rounding !== 0) rows.push({ label: "Pembulatan", value: person.rounding, signed: true });
  return rows;
}

export function personalTransferLines(bill: BillDraft, result: BillCalculation, person: PersonBreakdown): string[] {
  const lines: string[] = [];
  if (bill.payerMode === "single") {
    const payer = result.people.find((entry) => entry.id === bill.payerId);
    if (payer) {
      lines.push(payer.id === person.id ? "Kamu yang bayar dulu bill ini" : `Transfer ke ${payer.name}`);
    }
  } else if (bill.payerMode === "multi") {
    const outgoing = result.settlements.filter((item) => item.fromId === person.id);
    const incoming = result.settlements.filter((item) => item.toId === person.id);
    if (outgoing.length > 0) {
      lines.push(`Transfer ke ${outgoing.map((item) => item.toName).join(" & ")}`);
    } else if (incoming.length > 0) {
      lines.push(`Menerima transfer dari ${incoming.map((item) => item.fromName).join(" & ")}`);
    } else if (person.paid > 0) {
      lines.push("Sudah lunas (tidak perlu transfer)");
    }
  }
  if (lines.length > 0 && bill.paymentNote.trim()) {
    lines.push(bill.paymentNote.trim());
  }
  return lines;
}

export function planPersonalReceipt(bill: BillDraft, result: BillCalculation, person: PersonBreakdown): PersonalReceiptPlan {
  const entries = receiptLines(bill, person);
  const summaryRowsCount = personalSummaryRows(bill, result, person).length;
  const transferLines = personalTransferLines(bill, result, person);
  const contentEnd = PERSONAL_FIRST_BASELINE + Math.max(0, entries.length - 1) * PERSONAL_LINE_HEIGHT + 52;
  const summaryHeight = 28 + summaryRowsCount * 28;
  const payerHeight = transferLines.length > 0 ? 34 + transferLines.length * 30 + 26 : 0;
  const minSummaryTop = Math.max(920, RECEIPT_MIN_HEIGHT - RECEIPT_FOOTER_SPACE - summaryHeight - payerHeight - 24);
  const summaryTop = Math.max(minSummaryTop, contentEnd);
  const payerBoxTop = transferLines.length > 0 ? summaryTop + summaryHeight + 20 : null;
  const height = Math.max(RECEIPT_MIN_HEIGHT, summaryTop + summaryHeight + payerHeight + RECEIPT_FOOTER_SPACE + 24);

  return { summaryTop, summaryRowsCount, payerBoxTop, height };
}
