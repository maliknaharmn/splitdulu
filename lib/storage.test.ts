import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankBill } from "./bill";
import { readPersistedState, writePersistedState } from "./storage";

afterEach(() => vi.unstubAllGlobals());

function savedBill(id: string) {
  const bill = createBlankBill(id);
  bill.mode = "quick";
  bill.participants[0] = { id: "a", name: "Malik", quickAmount: 60_000 };
  bill.participants[1] = { id: "b", name: "Fadel", quickAmount: 40_000 };
  return bill;
}

describe("local bill storage", () => {
  it("restores a v3 draft and at most five valid recent bills", () => {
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

  it("migrates legacy v1 and v2 drafts cleanly while dropping removed payer fields", () => {
    const now = new Date().toISOString();
    const legacyV1 = {
      id: "legacy-v1",
      title: "Makan siang",
      mode: "itemized",
      participants: [
        { id: "a", name: "Malik", quickAmount: 60_000 },
        { id: "b", name: "Fadel", quickAmount: 40_000 },
      ],
      quickSubtotal: 100_000,
      items: [{ id: "item-1", name: "Sate", unitPrice: 50_000, quantity: 2, participantIds: ["a", "b"] }],
      discount: 10_000,
      tax: { kind: "percent", value: 1_000 },
      service: { kind: "percent", value: 500 },
      payerId: "b",
      expectedSubtotal: 1,
      expectedTotal: 1,
      createdAt: now,
      updatedAt: now,
    };
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify({ version: 1, draft: legacyV1, recent: [legacyV1] }) } });
    const restoredV1 = readPersistedState();
    expect(restoredV1.draft?.id).toBe("legacy-v1");
    expect(restoredV1.draft?.discount).toEqual({ kind: "amount", value: 10_000 });
    expect(restoredV1.draft?.taxBasis).toBe("subtotal_after_discount");
    expect(restoredV1.draft?.items[0].shares).toEqual({ a: 1, b: 1 });
    expect(restoredV1.draft).not.toHaveProperty("payerId");
    expect(restoredV1.draft).not.toHaveProperty("expectedSubtotal");
    expect(restoredV1.recent).toHaveLength(1);

    const legacyV2 = {
      ...savedBill("legacy-v2"),
      participants: [
        { id: "a", name: "Malik", quickAmount: 60_000, paidAmount: 60_000 },
        { id: "b", name: "Fadel", quickAmount: 40_000, paidAmount: 40_000 },
      ],
      payerMode: "multi",
      payerId: "a",
      paymentNote: "BCA 123456",
    };
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify({ version: 2, draft: legacyV2, recent: [legacyV2] }) } });
    const restoredV2 = readPersistedState();
    expect(restoredV2.draft?.id).toBe("legacy-v2");
    expect(restoredV2.draft).not.toHaveProperty("payerMode");
    expect(restoredV2.draft).not.toHaveProperty("paymentNote");
    expect(restoredV2.draft?.participants[0]).not.toHaveProperty("paidAmount");
    expect(restoredV2.recent).toHaveLength(1);
  });

  it("keeps the session usable when storage is denied", () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } } });
    expect(readPersistedState().error).toMatch(/tidak tersedia/);
    expect(writePersistedState(savedBill("draft"), [])).toMatch(/tidak tersedia/);
  });
});
