import { describe, expect, it } from "vitest";

import { calculateBill, createBlankBill } from "./bill";
import { applyScannedReceiptToBill, normalizeScannedReceipt, reconcileScannedReceipt } from "./receipt-scan";

describe("receipt scan normalization and mapping", () => {
  it("normalizes Indonesian restaurant receipts with PB1, service, and negative rounding", () => {
    const normalized = normalizeScannedReceipt({
      isReceipt: true,
      merchantName: "  Sushi Tei Grand Indonesia  ",
      items: [
        { name: "Salmon Sashimi", quantity: 2, unitPrice: 45_000, lineTotal: 90_000 },
        { name: "Ocha", quantity: 3, unitPrice: 10_000, lineTotal: 30_000 },
      ],
      subtotal: 120_000,
      discount: -10_000, // negative sign from receipt should normalize to positive discount
      serviceCharge: 5_500,
      tax: 11_550,
      extraFees: [],
      rounding: -50,
      grandTotal: 127_000,
      warnings: [],
    });

    expect(normalized.isReceipt).toBe(true);
    expect(normalized.merchantName).toBe("Sushi Tei Grand Indonesia");
    expect(normalized.discount).toBe(10_000);
    expect(normalized.rounding).toBe(-50);

    const check = reconcileScannedReceipt(normalized);
    expect(check.computedSubtotal).toBe(120_000);
    expect(check.computedTotal).toBe(127_000);
    expect(check.difference).toBe(0);
    expect(check.status).toBe("matched");
  });

  it("preserves exact line total when bundle price does not divide evenly by quantity", () => {
    const normalized = normalizeScannedReceipt({
      isReceipt: true,
      merchantName: "Kopi Kenangan",
      items: [{ name: "Promo 3 Kopi", quantity: 3, unitPrice: 16_667, lineTotal: 50_000 }],
      subtotal: 50_000,
      discount: 0,
      serviceCharge: 0,
      tax: 0,
      extraFees: [{ label: "Ongkir", amount: 12_000 }, { label: "Biaya Aplikasi", amount: 3_000 }],
      rounding: 0,
      grandTotal: 65_000,
      warnings: [],
    });

    expect(normalized.items[0]).toEqual({
      name: "Promo 3 Kopi (×3)",
      quantity: 1,
      unitPrice: 50_000,
      lineTotal: 50_000,
    });
    expect(reconcileScannedReceipt(normalized)).toMatchObject({
      computedSubtotal: 50_000,
      extraFeeTotal: 15_000,
      computedTotal: 65_000,
      difference: 0,
      status: "matched",
    });
  });

  it("flags mismatches cleanly and maps scanned receipt into BillDraft while preserving participants", () => {
    const normalized = normalizeScannedReceipt({
      isReceipt: true,
      merchantName: "Warung Bakmi",
      items: [{ name: "Bakmi Ayam", quantity: 2, unitPrice: 25_000, lineTotal: 50_000 }],
      subtotal: 50_000,
      discount: 0,
      serviceCharge: 0,
      tax: 5_000,
      extraFees: [{ label: "Ongkir", amount: 8_000 }],
      rounding: 0,
      grandTotal: 63_500,
      warnings: ["Angka paling bawah agak buram"],
    });

    expect(reconcileScannedReceipt(normalized)).toMatchObject({
      computedTotal: 63_000,
      difference: -500,
      status: "mismatch",
    });

    const draft = createBlankBill("existing");
    draft.participants[0].name = "Malik";
    draft.participants[1].name = "Fadel";
    let seq = 0;
    const patched = applyScannedReceiptToBill(draft, normalized, () => `scan-${++seq}`);

    expect(patched.title).toBe("Warung Bakmi");
    expect(patched.mode).toBe("itemized");
    expect(patched.participants.map((p) => p.name)).toEqual(["Malik", "Fadel"]);
    expect(patched.items).toEqual([{ id: "scan-1", name: "Bakmi Ayam", unitPrice: 25_000, quantity: 2, shares: {} }]);
    expect(patched.extraFee).toEqual({ label: "Ongkir", amount: 8_000, splitBy: "equal" });
    expect(patched.receiptTotal).toBe(63_500);

    // Subtotal and total are visible immediately even before owners are assigned
    const unassignedResult = calculateBill(patched);
    expect(unassignedResult.canProceed).toBe(false);
    expect(unassignedResult.subtotal).toBe(50_000);
    expect(unassignedResult.total).toBe(63_000);
    expect(unassignedResult.checks.receiptDifference).toBe(-500);

    // Once user assigns owners, total reconciles and canProceed becomes true
    patched.items[0].shares = { "person-1": 1, "person-2": 1 };
    const result = calculateBill(patched);
    expect(result.canProceed).toBe(true);
    expect(result.total).toBe(63_000);
    expect(result.checks.receiptDifference).toBe(-500);
  });

  it("does not crash when a scanned receipt with negative rounding and discount is applied before assigning owners", () => {
    const normalized = normalizeScannedReceipt({
      isReceipt: true,
      merchantName: "Sate Khas Senayan",
      items: [
        { name: "Sate Ayam Campur", quantity: 2, unitPrice: 55_000, lineTotal: 110_000 },
        { name: "Nasi Uduk Komplit", quantity: 1, unitPrice: 48_000, lineTotal: 48_000 },
        { name: "Es Teh Manis", quantity: 3, unitPrice: 15_000, lineTotal: 45_000 },
        { name: "Kerupuk", quantity: 1, unitPrice: 5_000, lineTotal: 5_000 },
      ],
      subtotal: 208_000,
      discount: -20_000,
      serviceCharge: 9_400,
      tax: 19_740,
      extraFees: [],
      rounding: -140,
      grandTotal: 217_000,
      warnings: [],
    });

    const draft = createBlankBill("negative-rounding-scan");
    let seq = 0;
    const patched = applyScannedReceiptToBill(draft, normalized, () => `item-${++seq}`);

    // Unassigned items + negative rounding must never throw
    const unassigned = calculateBill(patched);
    expect(unassigned.canProceed).toBe(false);
    expect(unassigned.subtotal).toBe(208_000);
    expect(unassigned.rounding).toBe(-140);
    expect(unassigned.total).toBe(217_000);
    expect(unassigned.checks.receiptDifference).toBe(0);

    // Partially assigning only a small item (< discount) must keep every person >= 0 without throwing
    patched.items[3].shares = { "person-1": 1 };
    const partial = calculateBill(patched);
    expect(partial.canProceed).toBe(false);
    expect(partial.people.every((person) => person.total >= 0)).toBe(true);

    // Once all items are assigned, full total reconciles cleanly
    patched.items[0].shares = { "person-1": 1, "person-2": 1 };
    patched.items[1].shares = { "person-1": 1 };
    patched.items[2].shares = { "person-1": 2, "person-2": 1 };
    const finalResult = calculateBill(patched);
    expect(finalResult.canProceed).toBe(true);
    expect(finalResult.total).toBe(217_000);
    expect(finalResult.people.reduce((sum, person) => sum + person.total, 0)).toBe(217_000);
  });

  it("handles non-receipt or malformed AI payloads safely", () => {
    expect(normalizeScannedReceipt(null).isReceipt).toBe(false);
    expect(normalizeScannedReceipt({ isReceipt: false, items: [], grandTotal: null }).isReceipt).toBe(false);
  });
});
