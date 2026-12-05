import { describe, expect, it } from "vitest";

import { calculateBill, createBlankBill } from "./bill";
import { buildWhatsAppText, formatRupiah, parsePercentInput, parseRupiahInput, parseSignedRupiahInput } from "./format";

describe("Indonesian inputs and formatting", () => {
  it("accepts rupiah integers, k shorthand, and signed rounding", () => {
    expect(parseRupiahInput("31.000")).toBe(31_000);
    expect(parseRupiahInput("Rp 31k")).toBe(31_000);
    expect(parseRupiahInput("31,5k")).toBe(31_500);
    expect(parseRupiahInput("31,5")).toBeNull();
    expect(parseSignedRupiahInput("-150")).toBe(-150);
    expect(parseSignedRupiahInput("+200")).toBe(200);
    expect(formatRupiah(31_500)).toBe("Rp31.500");
    expect(formatRupiah(-150)).toBe("−Rp150");
  });

  it("stores percentages as basis points without floating point drift", () => {
    expect(parsePercentInput("10,5")).toBe(1_050);
    expect(parsePercentInput("10.25%")).toBe(1_025);
    expect(parsePercentInput("10.123")).toBeNull();
  });

  it("builds concise and detailed WhatsApp summaries with payment note", () => {
    const bill = createBlankBill("wa");
    bill.title = "Kopi sore";
    bill.mode = "itemized";
    bill.participants[0].name = "Malik";
    bill.participants[1].name = "Fadel";
    bill.items = [{ id: "1", name: "Es Kopi", unitPrice: 20_000, quantity: 3, shares: { "person-1": 2, "person-2": 1 } }];
    bill.payerMode = "single";
    bill.payerId = "person-2";
    bill.paymentNote = "BCA 123456 a.n. Fadel";
    const result = calculateBill(bill);

    const shortText = buildWhatsAppText(bill, result);
    expect(shortText).toContain("BCA 123456 a.n. Fadel");
    expect(shortText).not.toContain("Es Kopi");

    const detailedText = buildWhatsAppText(bill, result, { detailed: true });
    expect(detailedText).toContain("Es Kopi (2 dari 3 porsi)");
    expect(detailedText).toContain("Malik → Fadel: Rp40.000");
  });
});
