import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { calculateBill, createBlankBill } from "./bill";
import { canvasDimensionsFor, MAX_CANVAS_AREA, renderReceipt } from "./receipt";

function largeBill(participantCount = 12, itemCount = 20) {
  const bill = createBlankBill("render");
  bill.mode = "itemized";
  bill.participants = Array.from({ length: participantCount }, (_, index) => ({ id: `person-${index}`, name: `Orang ${index + 1}`, quickAmount: 0, paidAmount: 0 }));
  bill.items = Array.from({ length: itemCount }, (_, index) => ({
    id: `item-${index}`,
    name: `Menu ${index + 1}`,
    unitPrice: 10_000,
    quantity: 2,
    shares: Object.fromEntries(bill.participants.map((person) => [person.id, 1])),
  }));
  bill.payerMode = "single";
  bill.payerId = "person-0";
  bill.paymentNote = "BCA 123456 a.n. Orang 1";
  return bill;
}

function mockCanvas() {
  const context = {
    beginPath: vi.fn(), roundRect: vi.fn(), fill: vi.fn(), stroke: vi.fn(),
    moveTo: vi.fn(), lineTo: vi.fn(), fillRect: vi.fn(), arc: vi.fn(),
    save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
    fillText: vi.fn(), measureText: (value: string) => ({ width: value.length * 10 }),
  };
  const canvas = {
    width: 0, height: 0,
    getContext: vi.fn(() => context),
    toBlob: vi.fn((callback: BlobCallback) => callback(new Blob(["png"], { type: "image/png" }))),
  };
  const createElement = vi.fn(() => canvas);
  vi.stubGlobal("document", { createElement, fonts: { load: vi.fn().mockResolvedValue([]) } });
  return { context, canvas, createElement };
}

beforeEach(() => vi.stubGlobal("Path2D", class {}));
afterEach(() => vi.unstubAllGlobals());

describe("single PNG rendering", () => {
  it("draws all item rows, payment note, and one summary per person on one canvas", async () => {
    const { context, canvas, createElement } = mockCanvas();
    const bill = largeBill(12, 20);
    const rendered = await renderReceipt(bill, calculateBill(bill), "full");
    expect(createElement).toHaveBeenCalledTimes(1);
    expect(canvas.toBlob).toHaveBeenCalledTimes(1);
    expect(rendered.width).toBe(1080);
    expect(rendered.blob.type).toBe("image/png");
    const calls = context.fillText.mock.calls;
    expect(calls.filter(([value]) => /^Menu \d+$/.test(value))).toHaveLength(240);
    expect(calls.some(([value]) => value === "Transfer: BCA 123456 a.n. Orang 1")).toBe(true);
    for (const label of ["Subtotal", "Diskon", "Pajak", "Service"]) {
      expect(calls.filter(([value]) => value === label)).toHaveLength(12);
    }
    expect(calls).toContainEqual(["dibuat dengan splitdulu.vercel.app", 142, rendered.height - 149]);
  });

  it("draws personal receipt with sharing formulas and payer transfer box", async () => {
    const { context } = mockCanvas();
    const bill = largeBill(2, 5);
    const rendered = await renderReceipt(bill, calculateBill(bill), "person-1");
    expect(rendered.width).toBe(1080);
    const calls = context.fillText.mock.calls;
    expect(calls.some(([value]) => value === "Transfer ke Orang 1")).toBe(true);
    expect(calls.some(([value]) => value === "BCA 123456 a.n. Orang 1")).toBe(true);
    expect(calls.some(([value]) => value === "2 × Rp10.000 ÷ 2 orang")).toBe(true);
  });

  it("downscales ultra-long receipts to stay under the iOS Safari canvas pixel limit", async () => {
    const { context } = mockCanvas();
    const bill = largeBill(20, 40);
    const rendered = await renderReceipt(bill, calculateBill(bill), "full");
    expect(rendered.width * rendered.height).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(rendered.width).toBeLessThan(1080);
    expect(context.scale).toHaveBeenCalled();

    const small = canvasDimensionsFor(1350);
    expect(small).toEqual({ width: 1080, height: 1350, scale: 1 });
  });

  it("rejects invalid bills and missing people before allocating a canvas", async () => {
    const { createElement } = mockCanvas();
    const bill = createBlankBill();
    await expect(renderReceipt(bill, calculateBill(bill), "full")).rejects.toThrow("Bill belum siap");
    const valid = largeBill(2, 2);
    await expect(renderReceipt(valid, calculateBill(valid), "missing")).rejects.toThrow("tidak ditemukan");
    expect(createElement).not.toHaveBeenCalled();
  });

  it("reports PNG encoding failures instead of offering a broken download", async () => {
    const { canvas } = mockCanvas();
    canvas.toBlob.mockImplementation((callback) => callback(null));
    const bill = largeBill(2, 2);
    await expect(renderReceipt(bill, calculateBill(bill), "full")).rejects.toThrow("Gambar PNG tidak berhasil dibuat");
  });
});
