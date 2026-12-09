import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { calculateBill, createBlankBill } from "./bill";
import { canvasDimensionsFor, copyReceiptImage, MAX_CANVAS_AREA, renderReceipt } from "./receipt";

function largeBill(participantCount = 12, itemCount = 20) {
  const bill = createBlankBill("render");
  bill.mode = "itemized";
  bill.participants = Array.from({ length: participantCount }, (_, index) => ({ id: `person-${index}`, name: `Orang ${index + 1}` }));
  bill.items = Array.from({ length: itemCount }, (_, index) => ({
    id: `item-${index}`,
    name: `Menu ${index + 1}`,
    unitPrice: 10_000,
    quantity: 2,
    shares: Object.fromEntries(bill.participants.map((person) => [person.id, 1])),
  }));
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
  it("draws all item rows and one summary per person on one combined canvas", async () => {
    const { context, canvas, createElement } = mockCanvas();
    const bill = largeBill(12, 20);
    const rendered = await renderReceipt(bill, calculateBill(bill));
    expect(createElement).toHaveBeenCalledTimes(1);
    expect(canvas.toBlob).toHaveBeenCalledTimes(1);
    expect(rendered.width).toBe(1080);
    expect(rendered.blob.type).toBe("image/png");
    const calls = context.fillText.mock.calls;
    expect(calls.filter(([value]) => /^Menu \d+$/.test(value))).toHaveLength(240);
    for (const label of ["Subtotal", "Diskon", "Pajak", "Service"]) {
      expect(calls.filter(([value]) => value === label)).toHaveLength(12);
    }
    expect(calls).toContainEqual(["dibuat dengan splitdulu.vercel.app", 142, rendered.height - 149]);
  });

  it("downscales ultra-long receipts to stay under the iOS Safari canvas pixel limit", async () => {
    const { context } = mockCanvas();
    const bill = largeBill(20, 40);
    const rendered = await renderReceipt(bill, calculateBill(bill));
    expect(rendered.width * rendered.height).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(rendered.width).toBeLessThan(1080);
    expect(context.scale).toHaveBeenCalled();

    const small = canvasDimensionsFor(1350);
    expect(small).toEqual({ width: 1080, height: 1350, scale: 1 });
  });

  it("rejects invalid bills before allocating a canvas", async () => {
    const { createElement } = mockCanvas();
    const bill = createBlankBill();
    await expect(renderReceipt(bill, calculateBill(bill))).rejects.toThrow("Bill belum siap");
    expect(createElement).not.toHaveBeenCalled();
  });

  it("copies the rendered PNG receipt directly to the clipboard without downloading", async () => {
    mockCanvas();
    const write = vi.fn().mockResolvedValue(undefined);
    class MockClipboardItem {
      constructor(public items: Record<string, Blob | Promise<Blob>>) {}
    }
    vi.stubGlobal("navigator", { clipboard: { write } });
    vi.stubGlobal("ClipboardItem", MockClipboardItem);

    const bill = largeBill(2, 2);
    await copyReceiptImage(bill, calculateBill(bill));
    expect(write).toHaveBeenCalledTimes(1);
    const [clipboardItems] = write.mock.calls[0];
    expect(clipboardItems).toHaveLength(1);
    const pngBlob = await clipboardItems[0].items["image/png"];
    expect(pngBlob.type).toBe("image/png");
  });

  it("reports PNG encoding failures instead of offering a broken download", async () => {
    const { canvas } = mockCanvas();
    canvas.toBlob.mockImplementation((callback) => callback(null));
    const bill = largeBill(2, 2);
    await expect(renderReceipt(bill, calculateBill(bill))).rejects.toThrow("Gambar PNG tidak berhasil dibuat");
  });
});
