import { afterEach, describe, expect, it, vi } from "vitest";

import { calculateBill, createBlankBill } from "./bill";
import { readPersistedState, writePersistedState } from "./storage";

afterEach(() => vi.unstubAllGlobals());

function savedBill(id: string) {
  const bill = createBlankBill(id);
  bill.mode = "equal";
  bill.participants[0] = { id: "a", name: "Malik" };
  bill.participants[1] = { id: "b", name: "Fadel" };
  bill.equalSubtotal = 100_000;
  return bill;
}

describe("local bill storage", () => {
  it("restores a v4 draft and at most five valid recent bills", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } });
    const draft = savedBill("draft");
    const recent = Array.from({ length: 6 }, (_, index) => savedBill(`bill-${index}`));
    expect(writePersistedState(draft, recent)).toBeNull();
    const restored = readPersistedState();
    expect(restored.draft?.id).toBe("draft");
    expect(restored.recent.map((bill) => bill.id)).toEqual(["bill-0", "bill-1", "bill-2", "bill-3", "bill-4"]);
  });

  it("ignores malformed or unknown-version payloads", () => {
    let payload = "not-json";
    vi.stubGlobal("window", { localStorage: { getItem: () => payload } });
    expect(readPersistedState().draft).toBeNull();
    payload = JSON.stringify({ version: 99, draft: savedBill("future") });
    expect(readPersistedState().recent).toEqual([]);
  });

  it("migrates legacy v1/v2/v3 quick bills and object extraFee into v4 cleanly", () => {
    const now = new Date().toISOString();
    const legacyV1Quick = {
      id: "legacy-v1-quick",
      title: "Makan siang",
      mode: "quick",
      participants: [
        { id: "a", name: "Malik", quickAmount: 60_000 },
        { id: "b", name: "Fadel", quickAmount: 40_000 },
      ],
      quickSubtotal: 100_000,
      items: [],
      discount: 10_000,
      tax: { kind: "percent", value: 1_000 },
      service: { kind: "percent", value: 500 },
      payerId: "b",
      expectedSubtotal: 1,
      expectedTotal: 1,
      createdAt: now,
      updatedAt: now,
    };
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify({ version: 1, draft: legacyV1Quick, recent: [legacyV1Quick] }) } });
    const restoredV1 = readPersistedState();
    expect(restoredV1.draft?.id).toBe("legacy-v1-quick");
    expect(restoredV1.draft?.mode).toBe("itemized");
    expect(restoredV1.draft?.items).toHaveLength(2);
    expect(restoredV1.draft?.items[0]).toMatchObject({ name: "Bagian Malik", unitPrice: 60_000, quantity: 1, shares: { a: 1 } });
    expect(restoredV1.draft?.extraFee).toBe(0);
    expect(restoredV1.draft).not.toHaveProperty("taxBasis");
    expect(restoredV1.draft).not.toHaveProperty("payerId");
    expect(calculateBill(restoredV1.draft!).subtotal).toBe(100_000);
    expect(restoredV1.recent).toHaveLength(1);

    const legacyV3 = {
      ...savedBill("legacy-v3"),
      mode: "quick",
      participants: [
        { id: "a", name: "Malik", quickAmount: 70_000 },
        { id: "b", name: "Fadel", quickAmount: 30_000 },
      ],
      taxBasis: "after_service",
      extraFee: { label: "Ongkir", amount: 12_000, splitBy: "equal" },
    };
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify({ version: 3, draft: legacyV3, recent: [legacyV3] }) } });
    const restoredV3 = readPersistedState();
    expect(restoredV3.draft?.id).toBe("legacy-v3");
    expect(restoredV3.draft?.mode).toBe("itemized");
    expect(restoredV3.draft?.extraFee).toBe(12_000);
    expect(restoredV3.draft?.participants[0]).not.toHaveProperty("quickAmount");
    expect(restoredV3.recent).toHaveLength(1);
  });

  it("keeps the session usable when storage is denied", () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } } });
    expect(readPersistedState().error).toMatch(/tidak tersedia/);
    expect(writePersistedState(savedBill("draft"), [])).toMatch(/tidak tersedia/);
  });
});
