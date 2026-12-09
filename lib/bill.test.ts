import { describe, expect, it } from "vitest";

import { allocate, calculateBill, createBlankBill, type BillDraft } from "./bill";

function validItemizedBill(): BillDraft {
  const bill = createBlankBill("test");
  bill.mode = "itemized";
  bill.participants = [
    { id: "a", name: "Malik" },
    { id: "b", name: "Fadel" },
  ];
  bill.items = [
    { id: "item-1", name: "Ayam", unitPrice: 31_000, quantity: 1, shares: { a: 1 } },
    { id: "item-2", name: "Steak", unitPrice: 45_000, quantity: 1, shares: { b: 1 } },
  ];
  bill.discount = { kind: "amount", value: 22_600 };
  bill.tax = { kind: "percent", value: 1_000 };
  bill.service = { kind: "percent", value: 500 };
  return bill;
}

describe("calculation engine", () => {
  it("uses largest remainder with stable participant order", () => {
    expect(allocate(10_000, [1, 1, 1])).toEqual([3_334, 3_333, 3_333]);
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });

  it("supports equal split mode with fallback names", () => {
    const bill = createBlankBill("equal");
    bill.mode = "equal";
    bill.participants.push({ id: "person-3", name: "" });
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
  });

  it("calculates Indonesian compound PB1 tax on top of service charge", () => {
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
  });

  it("supports percentage discounts, equal extra fees on active participants, and negative rounding", () => {
    const bill = createBlankBill("gofood");
    bill.mode = "itemized";
    bill.participants = [
      { id: "a", name: "Malik" },
      { id: "b", name: "Fadel" },
      { id: "c", name: "Adit" },
    ];
    bill.items = [
      { id: "i1", name: "Nasi Goreng", unitPrice: 60_000, quantity: 1, shares: { a: 1 } },
      { id: "i2", name: "Mie Goreng", unitPrice: 40_000, quantity: 1, shares: { b: 1 } },
    ];
    bill.discount = { kind: "percent", value: 2_000 };
    bill.extraFee = 15_000;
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
      { id: "a", name: "Malik" },
      { id: "b", name: "Fadel" },
      { id: "c", name: "Adit" },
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

  it("uses gross proportions for fixed charges after full discount", () => {
    const bill = validItemizedBill();
    bill.items[0].unitPrice = 600;
    bill.items[1].unitPrice = 400;
    bill.discount = { kind: "amount", value: 1_000 };
    bill.tax = { kind: "amount", value: 300 };
    bill.service = { kind: "amount", value: 200 };
    const result = calculateBill(bill);
    expect(result.canProceed).toBe(true);
    expect(result.people.map((person) => person.total)).toEqual([300, 200]);
    expect(result.total).toBe(500);
  });

  it("rejects discounts above subtotal, invalid items, and duplicate names", () => {
    const bill = validItemizedBill();
    bill.discount = { kind: "amount", value: 76_001 };
    bill.participants[1].name = "malik";
    const result = calculateBill(bill);
    expect(result.errors.map((error) => error.field)).toEqual(expect.arrayContaining(["discount", "participants"]));

    bill.items = [{ id: "x", name: "Item", unitPrice: 10_000, quantity: 1, shares: {} }];
    const itemResult = calculateBill(bill);
    expect(itemResult.canProceed).toBe(false);
    expect(itemResult.errors.some((error) => error.field === "items" && error.itemId === "x")).toBe(true);
  });

  it("preserves the balance invariant across many uneven allocations with rounding", () => {
    for (let base = 1; base <= 100; base += 1) {
      const bill = validItemizedBill();
      bill.items[0].unitPrice = base * 37 + 1;
      bill.items[1].unitPrice = base * 13 + 2;
      bill.discount = { kind: "amount", value: base % (bill.items[0].unitPrice + bill.items[1].unitPrice) };
      bill.service = { kind: "amount", value: base * 3 + 1 };
      bill.tax = { kind: "percent", value: 1_234 };
      bill.extraFee = base * 7;
      bill.rounding = base % 3 === 0 ? -Math.min(base, 50) : base % 17;
      const result = calculateBill(bill);
      expect(result.canProceed).toBe(true);
      expect(result.people.every((person) => person.total >= 0)).toBe(true);
      expect(result.people.reduce((sum, person) => sum + person.total, 0)).toBe(result.total);
    }
  });
});
