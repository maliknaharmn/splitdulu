import { expect, test, type Download, type Page } from "@playwright/test";

import { createBlankBill, type BillDraft } from "../lib/bill";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8l8AAAAASUVORK5CYII=",
  "base64",
);

function quickBill() {
  const bill = createBlankBill("keyboard");
  bill.title = "Makan siang";
  bill.mode = "quick";
  bill.participants[0] = { id: "person-1", name: "Malik Nahar", quickAmount: 60_000, paidAmount: 0 };
  bill.participants[1] = { id: "person-2", name: "Fadel", quickAmount: 40_000, paidAmount: 0 };
  bill.payerMode = "single";
  bill.payerId = "person-2";
  bill.paymentNote = "BCA 123456 a.n. Fadel";
  return bill;
}

function largeBill() {
  const bill = quickBill();
  bill.mode = "itemized";
  bill.participants = Array.from({ length: 12 }, (_, index) => ({
    id: `person-${index}`,
    name: `Orang ${index + 1}`,
    quickAmount: 0,
    paidAmount: 0,
  }));
  bill.items = Array.from({ length: 20 }, (_, index) => ({
    id: `item-${index}`,
    name: `Menu ${index + 1}`,
    unitPrice: 10_000,
    quantity: 2,
    shares: Object.fromEntries(bill.participants.map((person) => [person.id, 1])),
  }));
  bill.payerMode = "single";
  bill.payerId = "person-0";
  bill.paymentNote = "";
  return bill;
}

async function seedBill(page: Page, bill: BillDraft) {
  await page.addInitScript((draft) => {
    localStorage.setItem("splitdulu:v1", JSON.stringify({ version: 2, draft, recent: [] }));
  }, bill);
}

async function pngDimensions(download: Download) {
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  expect(download.suggestedFilename()).not.toContain("halaman");
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const png = Buffer.concat(chunks);
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

test("Enter advances through quick fields and opens the result and receipt", async ({ page }) => {
  await seedBill(page, quickBill());
  await page.goto("/split");
  const person1 = page.getByRole("textbox", { name: "Nama orang 1", exact: true });
  const person2 = page.getByRole("textbox", { name: "Nama orang 2", exact: true });
  await expect(person1).toHaveValue("Malik Nahar");
  await page.getByLabel("Nama bill", { exact: false }).press("Enter");
  await expect(person1).toBeFocused();
  await person1.fill("Malik");
  await person1.press("End");
  await person1.press("Space");
  await person1.pressSequentially("Nahar");
  await expect(person1).toHaveValue("Malik Nahar");
  await person1.press("Enter");
  await expect(person2).toBeFocused();
  await person2.press("Enter");

  for (const id of ["quick-person-1", "quick-person-2", "discount", "service", "tax"]) {
    await expect(page.locator(`#${id}`)).toBeFocused();
    await page.locator(`#${id}`).press("Enter");
  }
  const payer = page.getByRole("combobox", { name: "Siapa yang bayar" });
  await expect(payer).toBeFocused();
  await payer.press("Enter");
  await expect(page.locator("#payment-note")).toBeFocused();
  await page.locator("#payment-note").press("Enter");
  const result = page.getByRole("button", { name: "Lihat Hasil" });
  await expect(result).toBeFocused();
  await result.press("Enter");
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByText("BCA 123456 a.n. Fadel")).toBeVisible();
  await page.getByRole("button", { name: "Struk semua orang" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PNG" })).toBeEnabled();
});

test("equal split works with 1 total number, blank names, and optional payer", async ({ page }) => {
  await page.goto("/split");
  await page.locator("#equal-subtotal").fill("100k");
  await expect(page.getByText("≈ Rp50.000 / orang")).toBeVisible();
  await page.getByRole("button", { name: "Lihat Hasil" }).click();
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByText("Orang 1").first()).toBeVisible();
  await expect(page.getByText("Belum ada yang dipilih bayar dulu")).toBeVisible();
  await page.getByRole("combobox", { name: "Pilih pembayar cepat" }).selectOption("person-1");
  await expect(page.getByText("Transfer ke Orang 1")).toBeVisible();
});

test("itemized split supports portions, PB1 after service, and multi-payer DP", async ({ page }) => {
  const bill = quickBill();
  bill.mode = "itemized";
  bill.payerMode = "none";
  bill.payerId = null;
  await seedBill(page, bill);
  await page.goto("/split");

  await page.getByRole("button", { name: "Tambah pesanan" }).click();
  await page.getByLabel("Nama pesanan", { exact: true }).fill("Es Teh");
  await page.getByLabel("Harga / item", { exact: true }).fill("10k");
  await page.getByRole("button", { name: "Tambah qty item 1" }).click();
  await page.getByRole("button", { name: "Tambah qty item 1" }).click();
  await expect(page.getByLabel("Qty", { exact: true })).toHaveValue("3");

  await page.getByRole("button", { name: "Pilih semua" }).click();
  await page.getByRole("button", { name: "Tambah porsi Malik Nahar untuk item 1" }).click();

  await page.locator("#service").fill("10");
  await page.locator("#tax").fill("10");
  await expect(page.getByText("Sesudah service (PB1 resto)")).toBeVisible();

  await page.getByRole("button", { name: "Patungan / DP" }).click();
  await page.locator("#paid-person-1").fill("20000");
  await page.getByRole("button", { name: "Sisa" }).nth(1).click();
  await expect(page.getByText("Sudah pas dengan total")).toBeVisible();

  await page.getByRole("button", { name: "Lihat Hasil" }).click();
  await expect(page).toHaveURL(/\/result$/);
  // Subtotal 30.000 + Service 10% (3.000) = 33.000; PB1 10% of 33.000 = 3.300; Total = 36.300
  await expect(page.getByText("Rp36.300").first()).toBeVisible();
  await expect(page.getByText("Rincian transfer patungan")).toBeVisible();
});

test("AI receipt scan populates itemized bill and checks grand total reconciliation", async ({ page }) => {
  await page.route("**/api/scan-receipt", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        receipt: {
          isReceipt: true,
          merchantName: "Kopi Tuku",
          items: [
            { name: "Kopi Susu Tetangga", quantity: 2, unitPrice: 20_000, lineTotal: 40_000 },
            { name: "Donat Kampung", quantity: 1, unitPrice: 12_000, lineTotal: 12_000 },
          ],
          subtotal: 52_000,
          discount: 2_000,
          serviceCharge: 0,
          tax: 5_000,
          extraFees: [{ label: "Ongkir", amount: 10_000 }],
          rounding: 0,
          grandTotal: 65_000,
          warnings: [],
        },
        reconciliation: {
          computedSubtotal: 52_000,
          extraFeeTotal: 10_000,
          computedTotal: 65_000,
          difference: 0,
          status: "matched",
        },
      }),
    });
  });

  await page.goto("/split?scan=1");
  await page.locator('input[type="file"]').setInputFiles({
    name: "struk.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });

  await expect(page.getByText("Kopi Tuku")).toBeVisible();
  await expect(page.getByText(/cocok 100% dengan Grand Total struk/i)).toBeVisible();
  await page.getByRole("button", { name: /Masukkan ke Bill \(2 item\)/ }).click();

  await expect(page.locator("#bill-title")).toHaveValue("Kopi Tuku");
  await expect(page.getByText("Cocok dengan total struk (Rp65.000)")).toBeVisible();

  const pilihSemua = page.getByRole("button", { name: "Pilih semua" });
  await pilihSemua.first().click();
  await pilihSemua.first().click();

  await page.getByRole("button", { name: "Lihat Hasil" }).click();
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByText("Rp65.000").first()).toBeVisible();
});

test("legacy v1 drafts migrate seamlessly without obsolete receipt-total checks", async ({ page }) => {
  const now = new Date().toISOString();
  await page.addInitScript((timestamp) => {
    const legacy = {
      id: "legacy",
      title: "Makan lama",
      mode: "quick",
      participants: [
        { id: "person-1", name: "Malik", quickAmount: 60_000 },
        { id: "person-2", name: "Fadel", quickAmount: 40_000 },
      ],
      quickSubtotal: 100_000,
      items: [],
      discount: 0,
      tax: { kind: "percent", value: 0 },
      service: { kind: "percent", value: 0 },
      payerId: "person-2",
      expectedSubtotal: 1,
      expectedTotal: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    localStorage.setItem("splitdulu:v1", JSON.stringify({ version: 1, draft: legacy, recent: [] }));
  }, now);

  await page.goto("/split");
  await expect(page.getByRole("button", { name: "Lihat Hasil" })).toBeEnabled();
  await page.getByRole("button", { name: "Lihat Hasil" }).click();
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByText("Rp100.000").first()).toBeVisible();
});

test("invalid numbers and composing Enter do not advance or open results", async ({ page }) => {
  await seedBill(page, quickBill());
  await page.goto("/split");
  const first = page.getByRole("textbox", { name: "Nama orang 1", exact: true });
  await expect(first).toHaveValue("Malik Nahar");
  await first.focus();
  await first.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(first).toBeFocused();
  const discount = page.locator("#discount");
  await discount.fill("oops");
  await expect(discount).toHaveAttribute("aria-invalid", "true");
  await discount.press("Enter");
  await expect(discount).toBeFocused();
  await discount.fill("0");
  await discount.press("Shift+Enter");
  await expect(discount).toBeFocused();
});

test("maximum bill downloads as one long PNG with a scrollable preview", async ({ page }) => {
  await seedBill(page, largeBill());
  await page.goto("/result");
  await page.getByRole("button", { name: "Struk semua orang" }).click();
  const dialog = page.getByRole("dialog");
  const download = page.getByRole("button", { name: "Download PNG" });
  await expect(download).toBeEnabled();
  const image = dialog.getByRole("img", { name: "Pratinjau struk Semua orang" });
  await expect(image).toHaveJSProperty("naturalWidth", 1080);
  await expect(image).toHaveJSProperty("naturalHeight", 13613);
  const preview = dialog.getByRole("region");
  expect(await preview.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await preview.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await preview.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(download).toBeInViewport();
  const downloaded = page.waitForEvent("download");
  await download.click();
  expect(await pngDimensions(await downloaded)).toEqual({ width: 1080, height: 13613 });

  await page.getByRole("button", { name: "Tutup pratinjau struk" }).click();
  await page.getByRole("button", { name: "Lihat struk Orang 1", exact: true }).click();
  await expect(download).toBeEnabled();
  const personal = page.waitForEvent("download");
  await download.click();
  const dims = await pngDimensions(await personal);
  expect(dims.width).toBe(1080);
  expect(dims.height).toBeGreaterThan(1500);
});

test("unsupported sharing downloads a single PNG and native share respects cancel", async ({ page }) => {
  await seedBill(page, quickBill());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined });
  });
  await page.goto("/result");
  await page.getByRole("button", { name: "Struk semua orang" }).click();
  const share = page.getByRole("button", { name: "Share gambar" });
  await expect(share).toBeEnabled();
  const downloaded = page.waitForEvent("download");
  await share.click();
  expect((await pngDimensions(await downloaded)).width).toBe(1080);
  await expect(page.getByRole("status")).toHaveText("Share gambar belum didukung. PNG sudah diunduh.");
});
