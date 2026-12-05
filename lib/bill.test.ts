import { describe, expect, it } from "vitest";

import { allocate, calculateBill, createBlankBill, type BillDraft } from "./bill";

function validQuickBill(): BillDraft {
  const bill = createBlankBill("test");
  bill.mode = "quick";
  bill.participants = [
    { id: "a", name: "Malik", quickAmount: 31_000, paidAmount: 0 },
    { id: "b", name: "Fadel", quickAmount: 45_000, paidAmount: 0 },
  ];
  bill.discount = { kind: "amount", value: 22_600 };
  bill.tax = { kind: "percent", value: 1_000 };
  bill.service = { kind: "percent", value: 500 };
  bill.taxBasis = "subtotal_after_discount";
  bill.payerMode = "single";
  bill.payerId = "b";
  return bill;
}

describe("calculation engine", () => {
  it("uses largest remainder with stable participant order", () => {
    expect(allocate(10_000, [1, 1, 1])).toEqual([3_334, 3_333, 3_333]);
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });

  it("supports equal split mode with optional payer and fallback names", () => {
    const bill = createBlankBill("equal");
    bill.mode = "equal";
    bill.participants.push({ id: "person-3", name: "", quickAmount: 0, paidAmount: 0 });
    bill.equalSubtotal = 100_000;
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.subtotal).toBe(100_000);
    expect(result.total).toBe(100_000);
    expect(result.people.map((person) => [person.name, person.total])).toEqual([
      ["Orang 1", 33_334],
      ["Orang 2", 33_333],
      ["Orang 3", 33_333],
    ]);
    expect(result.settlements).toEqual([]);
  });

  it("auto-computes subtotal in quick mode without forcing a separate subtotal input", () => {
    const result = calculateBill(validQuickBill());
    expect(result.canProceed).toBe(true);
    expect(result.subtotal).toBe(76_000);
    expect(result.total).toBe(61_410);
    expect(result.people.map((person) => person.total)).toEqual([25_049, 36_361]);
    expect(result.settlements).toMatchObject([{ fromName: "Malik", toName: "Fadel", amount: 25_049 }]);
    expect(result.people.reduce((sum, person) => sum + person.total, 0)).toBe(result.total);
  });

  it("calculates Indonesian compound PB1 tax on top of service charge by default", () => {
    const bill = createBlankBill("pb1");
    bill.mode = "equal";
    bill.equalSubtotal = 100_000;
    bill.service = { kind: "percent", value: 500 };
    bill.tax = { kind: "percent", value: 1_000 };
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.service).toBe(5_000);
    expect(result.tax).toBe(10_500);
    expect(result.total).toBe(115_500);
    expect(result.people.map((person) => person.total)).toEqual([57_750, 57_750]);

    bill.taxBasis = "subtotal_after_discount";
    const parallel = calculateBill(bill);
    expect(parallel.tax).toBe(10_000);
    expect(parallel.total).toBe(115_000);
  });

  it("supports percentage discounts, extra fees (equal & proportional), and negative/positive rounding", () => {
    const bill = createBlankBill("gofood");
    bill.mode = "quick";
    bill.participants = [
      { id: "a", name: "Malik", quickAmount: 60_000, paidAmount: 0 },
      { id: "b", name: "Fadel", quickAmount: 40_000, paidAmount: 0 },
      { id: "c", name: "Adit", quickAmount: 0, paidAmount: 0 },
    ];
    bill.discount = { kind: "percent", value: 2_000 };
    bill.extraFee = { label: "Ongkir + Aplikasi", amount: 15_000, splitBy: "equal" };
    bill.rounding = -200;
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.discount).toBe(20_000);
    expect(result.extraFee).toBe(15_000);
    expect(result.total).toBe(94_800);
    expect(result.people[2].extraFee).toBe(0);
    expect(result.people[2].total).toBe(0);
    expect(result.people[0].extraFee).toBe(7_500);
    expect(result.people[1].extraFee).toBe(7_500);
    expect(result.people.reduce((sum, person) => sum + person.total, 0)).toBe(result.total);
    expect(result.people.every((person) => person.total >= 0)).toBe(true);
  });

  it("splits shared items equally and with custom portions/weights", () => {
    const bill = createBlankBill("weighted");
    bill.mode = "itemized";
    bill.participants = [
      { id: "a", name: "Malik", quickAmount: 0, paidAmount: 0 },
      { id: "b", name: "Fadel", quickAmount: 0, paidAmount: 0 },
      { id: "c", name: "Adit", quickAmount: 0, paidAmount: 0 },
    ];
    bill.items = [
      { id: "tea", name: "Es Teh", unitPrice: 10_000, quantity: 3, shares: { a: 2, b: 1 } },
      { id: "fries", name: "Fries", unitPrice: 5_000, quantity: 2, shares: { a: 1, b: 1, c: 1 } },
    ];
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.subtotal).toBe(40_000);
    expect(result.people.map((person) => person.total)).toEqual([23_334, 13_333, 3_333]);
    expect(result.people[0].itemShares[0]).toMatchObject({ shareWeight: 2, totalWeight: 3, ownerCount: 2, amount: 20_000 });
  });

  it("computes minimal balanced transfers for multi-payer bills (DP / split payment)", () => {
    const bill = createBlankBill("multi");
    bill.mode = "quick";
    bill.participants = [
      { id: "a", name: "Malik", quickAmount: 100_000, paidAmount: 200_000 },
      { id: "b", name: "Fadel", quickAmount: 100_000, paidAmount: 150_000 },
      { id: "c", name: "Adit", quickAmount: 150_000, paidAmount: 0 },
    ];
    bill.payerMode = "multi";
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.checks.paidDifference).toBe(0);
    expect(result.settlements).toEqual([
      { fromId: "c", fromName: "Adit", toId: "a", toName: "Malik", amount: 100_000 },
      { fromId: "c", fromName: "Adit", toId: "b", toName: "Fadel", amount: 50_000 },
    ]);

    bill.participants[1].paidAmount = 100_000;
    const mismatch = calculateBill(bill);
    expect(mismatch.canProceed).toBe(false);
    expect(mismatch.checks.paidDifference).toBe(-50_000);
  });

  it("uses gross proportions for fixed charges after full discount", () => {
    const bill = validQuickBill();
    bill.participants[0].quickAmount = 600;
    bill.participants[1].quickAmount = 400;
    bill.discount = { kind: "amount", value: 1_000 };
    bill.tax = { kind: "amount", value: 300 };
    bill.service = { kind: "amount", value: 200 };
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.people.map((person) => person.total)).toEqual([300, 200]);
    expect(result.total).toBe(500);
  });

  it("rejects discounts above subtotal, invalid items, and duplicate names", () => {
    const bill = validQuickBill();
    bill.discount = { kind: "amount", value: 76_001 };
    bill.participants[1].name = "malik";
    const result = calculateBill(bill);
    expect(result.errors.map((error) => error.field)).toEqual(expect.arrayContaining(["discount", "participants"]));

    bill.mode = "itemized";
    bill.items = [{ id: "x", name: "Item", unitPrice: 10_000, quantity: 1, shares: {} }];
    const itemResult = calculateBill(bill);
    expect(itemResult.canProceed).toBe(false);
    expect(itemResult.errors.some((error) => error.field === "items" && error.itemId === "x")).toBe(true);
  });

  it("preserves the balance invariant across many uneven allocations with rounding", () => {
    for (let base = 1; base <= 100; base += 1) {
      const bill = validQuickBill();
      bill.participants[0].quickAmount = base * 37 + 1;
      bill.participants[1].quickAmount = base * 13 + 2;
      bill.discount = { kind: "amount", value: base % (bill.participants[0].quickAmount + bill.participants[1].quickAmount) };
      bill.service = { kind: "amount", value: base * 3 + 1 };
      bill.tax = { kind: "percent", value: 1_234 };
      bill.taxBasis = base % 2 === 0 ? "after_service" : "subtotal_after_discount";
      bill.extraFee = { label: "Ongkir", amount: base * 7, splitBy: base % 2 === 0 ? "equal" : "proportional" };
      bill.rounding = base % 3 === 0 ? -Math.min(base, 50) : base % 17;
      const result = calculateBill(bill);
      expect(result.canProceed).toBe(true);
      expect(result.people.every((person) => person.total >= 0)).toBe(true);
      expect(result.people.reduce((sum, person) => sum + person.total, 0)).toBe(result.total);
      expect(result.settlements.reduce((sum, transfer) => sum + transfer.amount, 0)).toBe(result.total - result.people[1].total);
    }
  });
});
