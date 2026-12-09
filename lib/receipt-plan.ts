import { type BillCalculation, type BillDraft, type PersonBreakdown } from "./bill";
import { formatItemShareNote } from "./format";

export const FULL_FIRST_TOP = 556;
export const RECEIPT_MIN_HEIGHT = 1350;
export const RECEIPT_FOOTER_SPACE = 195;
export const FULL_SECTION_HEADER = 54;
export const FULL_LINE_HEIGHT = 45;
export const FULL_SECTION_SUMMARY = 94;
export const FULL_SECTION_SUMMARY_EXTRA = 30;
export const FULL_SECTION_GAP = 18;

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

export function planFullReceipt(bill: BillDraft, result: BillCalculation): FullReceiptPlan {
  const firstTop = FULL_FIRST_TOP;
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
