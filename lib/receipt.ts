import { billTitle, extraFeeLabel, type BillCalculation, type BillDraft, type PersonBreakdown } from "./bill";
import { formatDate, formatRupiah, formatSignedRupiah } from "./format";
import {
  FULL_LINE_HEIGHT,
  FULL_SECTION_HEADER,
  fullHeaderBannerLines,
  PERSONAL_FIRST_BASELINE,
  PERSONAL_LINE_HEIGHT,
  personalSummaryRows,
  personalTransferLines,
  planFullReceipt,
  planPersonalReceipt,
  receiptLines,
  type FullReceiptPlan,
  type FullReceiptSection,
  type PersonalReceiptPlan,
} from "./receipt-plan";

export const RECEIPT_WIDTH = 1080;
// Keep total canvas pixels safely below iOS Safari's 16,777,216 px ceiling.
export const MAX_CANVAS_AREA = 15_000_000;

export type ReceiptSelection = "full" | string;
export type RenderedReceipt = { blob: Blob; width: number; height: number };

const ink = "#171B16";
const muted = "#687064";
const lime = "#C8F269";

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number, fill: string) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fillStyle = fill;
  context.fill();
}

function line(context: CanvasRenderingContext2D, x: number, y: number, width: number) {
  context.strokeStyle = "#DFE5D9";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x + width, y);
  context.stroke();
}

function font(context: CanvasRenderingContext2D, size: number, weight: number) {
  context.font = `${weight} ${size}px Montserrat`;
}

function clippedText(context: CanvasRenderingContext2D, value: string, maxWidth: number): string {
  if (context.measureText(value).width <= maxWidth) return value;
  let end = value.length;
  while (end > 0 && context.measureText(`${value.slice(0, end)}…`).width > maxWidth) end -= 1;
  return `${value.slice(0, end)}…`;
}

function text(context: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, weight: number, color = ink, maxWidth?: number, align: CanvasTextAlign = "left") {
  font(context, size, weight);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = "alphabetic";
  context.fillText(maxWidth ? clippedText(context, value, maxWidth) : value, x, y);
}

function fittedText(context: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, initialSize = 82) {
  let size = initialSize;
  font(context, size, 800);
  while (size > 43 && context.measureText(value).width > maxWidth) {
    size -= 2;
    font(context, size, 800);
  }
  text(context, value, x, y, size, 800);
}

function drawBrand(context: CanvasRenderingContext2D) {
  const path = new Path2D("M49 1h44c17 0 26 9 26 23 0 15-9 23-25 23H59c-11 0-16-5-16-13 0-9-5-14-13-14-9 0-15 8-15 18 0 14 13 21 37 28l25 7c28 8 43 21 43 43 0 22-19 34-47 34H25C9 150 0 142 0 128c0-14 9-23 24-23h37c-1 17 5 26 16 26 10 0 16-7 16-16 0-10-8-16-25-21l-27-8C13 78 0 63 0 43 0 18 21 1 49 1Z");
  context.save();
  context.translate(142, 145);
  context.scale(0.31, 0.31);
  context.fillStyle = "#B8E944";
  context.fill(path);
  context.restore();
  text(context, "Split", 191, 184, 32, 700);
  const splitWidth = context.measureText("Split").width;
  text(context, "Dulu", 191 + splitWidth, 184, 32, 800);
  text(context, "SPLIT RECEIPT", 937, 184, 17, 800, "#8A9586", undefined, "right");
  line(context, 142, 230, 796);
}

function drawBase(context: CanvasRenderingContext2D, bill: BillDraft, height: number) {
  context.fillStyle = "#F4F5EE";
  context.fillRect(0, 0, RECEIPT_WIDTH, height);
  context.beginPath();
  context.arc(970, 100, 226, 0, Math.PI * 2);
  context.fillStyle = lime;
  context.fill();
  context.beginPath();
  context.arc(65, height - 98, 182, 0, Math.PI * 2);
  context.fillStyle = "#EBE7F7";
  context.fill();
  roundedRect(context, 80, 84, 920, height - 170, 46, "#FFFFFF");
  drawBrand(context);
  text(context, billTitle(bill), 142, 300, 48, 800, ink, 796);
  text(context, formatDate(bill.updatedAt), 142, 339, 20, 500, muted);
}

function drawWatermark(context: CanvasRenderingContext2D, height: number) {
  line(context, 142, height - 177, 796);
  text(context, "dibuat dengan splitdulu.vercel.app", 142, height - 149, 19, 700, "#7F897B");
  context.beginPath();
  context.arc(922, height - 156, 11, 0, Math.PI * 2);
  context.fillStyle = lime;
  context.fill();
}

function drawFullSection(context: CanvasRenderingContext2D, bill: BillDraft, result: BillCalculation, section: FullReceiptSection, hasExtraSummaryRow: boolean) {
  const person = result.people[section.personIndex];
  const entries = receiptLines(bill, person);
  const { top } = section;
  roundedRect(context, 142, top, 796, 48, 15, "#EAF7D2");
  const amount = formatRupiah(person.total);
  font(context, 23, 800);
  const amountWidth = context.measureText(amount).width;
  text(context, `${String(section.personIndex + 1).padStart(2, "0")}   ${person.name}`, 162, top + 31, 22, 800, ink, Math.max(120, 748 - amountWidth - 20));
  text(context, amount, 918, top + 31, 23, 800, ink, undefined, "right");

  entries.forEach((entry, index) => {
    const rowTop = top + FULL_SECTION_HEADER + index * FULL_LINE_HEIGHT;
    const rowAmount = formatRupiah(entry.amount);
    font(context, 20, 800);
    const availableTextWidth = Math.max(160, 796 - context.measureText(rowAmount).width - 30);
    text(context, entry.name, 152, rowTop + 20, 20, 700, ink, availableTextWidth);
    text(context, entry.formula, 152, rowTop + 39, 16, 500, muted, availableTextWidth);
    text(context, rowAmount, 938, rowTop + 28, 20, 800, ink, undefined, "right");
  });

  const summaryTop = top + FULL_SECTION_HEADER + entries.length * FULL_LINE_HEIGHT;
  line(context, 142, summaryTop + 4, 796);
  const summaryRows: Array<Array<{ label: string; display: string }>> = [
    [
      { label: "Subtotal", display: formatRupiah(person.gross) },
      { label: "Diskon", display: person.discount > 0 ? `−${formatRupiah(person.discount)}` : "Rp0" },
    ],
    [
      { label: "Pajak", display: formatRupiah(person.tax) },
      { label: "Service", display: formatRupiah(person.service) },
    ],
  ];
  if (hasExtraSummaryRow) {
    summaryRows.push([
      { label: extraFeeLabel(bill), display: formatRupiah(person.extraFee) },
      { label: "Pembulatan", display: formatSignedRupiah(person.rounding) },
    ]);
  }
  summaryRows.forEach((row, rowIndex) => {
    const y = summaryTop + 32 + rowIndex * 30;
    row.forEach((cell, columnIndex) => {
      const left = columnIndex === 0 ? 152 : 548;
      const right = columnIndex === 0 ? 519 : 938;
      text(context, cell.label, left, y, 18, 600, muted, 180);
      text(context, cell.display, right, y, 18, 700, ink, undefined, "right");
    });
  });
}

function drawFull(context: CanvasRenderingContext2D, bill: BillDraft, result: BillCalculation, plan: FullReceiptPlan) {
  text(context, "TOTAL TAGIHAN", 142, 406, 20, 800, muted);
  fittedText(context, formatRupiah(result.total), 142, 490, 796);
  const bannerLines = fullHeaderBannerLines(bill, result);
  if (bannerLines.length > 0) {
    const bannerHeight = bannerLines.length === 1 ? 56 : 86;
    roundedRect(context, 142, 521, 796, bannerHeight, 18, "#EAF7D2");
    text(context, bannerLines[0], 166, 557, 22, 700, "#385D1B", 744);
    if (bannerLines[1]) {
      text(context, bannerLines[1], 166, 588, 18, 600, "#4C6E2A", 744);
    }
  }
  text(context, "RINCIAN PER ORANG", 142, plan.firstTop - 16, 19, 800, muted);
  plan.sections.forEach((section) => drawFullSection(context, bill, result, section, plan.hasExtraSummaryRow));
}

function drawPersonal(context: CanvasRenderingContext2D, bill: BillDraft, result: BillCalculation, person: PersonBreakdown, plan: PersonalReceiptPlan) {
  text(context, "BAGIAN UNTUK", 142, 407, 20, 800, muted);
  text(context, person.name, 142, 458, 48, 800, ink, 796);
  fittedText(context, formatRupiah(person.total), 142, 542, 796, 78);
  line(context, 142, 584, 796);
  text(context, bill.mode === "itemized" ? "PESANANMU" : "NOMINAL DASAR", 142, 628, 19, 800, muted);

  const entries = receiptLines(bill, person);
  entries.forEach((entry, index) => {
    const y = PERSONAL_FIRST_BASELINE + index * PERSONAL_LINE_HEIGHT;
    const amountText = formatRupiah(entry.amount);
    font(context, 22, 700);
    const amountWidth = context.measureText(amountText).width;
    const availableWidth = Math.max(80, 796 - amountWidth - 24);
    text(context, entry.name, 142, y, 22, 600, ink, availableWidth);
    text(context, entry.formula, 142, y + 18, 15, 500, muted, availableWidth);
    text(context, amountText, 938, y + 6, 22, 700, ink, undefined, "right");
  });

  line(context, 142, plan.summaryTop, 796);
  const rows = personalSummaryRows(bill, result, person);
  rows.forEach((row, index) => {
    const y = plan.summaryTop + 29 + index * 28;
    const display = row.signed
      ? formatSignedRupiah(row.value)
      : row.value < 0
        ? `−${formatRupiah(Math.abs(row.value))}`
        : formatRupiah(row.value);
    text(context, row.label, 142, y, 20, 600, muted, 480);
    text(context, display, 938, y, 20, 700, ink, undefined, "right");
  });

  const transferLines = personalTransferLines(bill, result, person);
  if (plan.payerBoxTop !== null && transferLines.length > 0) {
    const boxHeight = 30 + transferLines.length * 30;
    roundedRect(context, 142, plan.payerBoxTop, 796, boxHeight, 18, "#EAF7D2");
    transferLines.forEach((entry, index) => {
      text(context, entry, 166, plan.payerBoxTop! + 36 + index * 30, index === 0 ? 21 : 18, index === 0 ? 700 : 600, "#385D1B", 744);
    });
  }
}

export function canvasDimensionsFor(logicalHeight: number): { width: number; height: number; scale: number } {
  const area = RECEIPT_WIDTH * logicalHeight;
  if (area <= MAX_CANVAS_AREA) {
    return { width: RECEIPT_WIDTH, height: logicalHeight, scale: 1 };
  }
  const scale = Math.sqrt(MAX_CANVAS_AREA / area);
  return {
    width: Math.max(360, Math.floor(RECEIPT_WIDTH * scale)),
    height: Math.max(450, Math.floor(logicalHeight * scale)),
    scale,
  };
}

export async function renderReceipt(bill: BillDraft, result: BillCalculation, selection: ReceiptSelection): Promise<RenderedReceipt> {
  if (!result.canProceed) throw new Error("Bill belum siap untuk dibagikan.");
  const person = selection === "full" ? null : result.people.find((entry) => entry.id === selection);
  if (selection !== "full" && !person) throw new Error("Orang untuk struk tidak ditemukan.");
  await Promise.all([
    document.fonts.load("500 32px Montserrat"),
    document.fonts.load("700 32px Montserrat"),
    document.fonts.load("800 82px Montserrat"),
  ]);
  const fullPlan = person ? null : planFullReceipt(bill, result);
  const personalPlan = person ? planPersonalReceipt(bill, result, person) : null;
  const logicalHeight = personalPlan?.height ?? fullPlan!.height;
  const { width, height, scale } = canvasDimensionsFor(logicalHeight);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Browser tidak dapat membuat gambar struk.");

  if (scale < 1) {
    context.save();
    context.scale(scale, scale);
  }
  drawBase(context, bill, logicalHeight);
  if (person && personalPlan) drawPersonal(context, bill, result, person, personalPlan);
  else if (fullPlan) drawFull(context, bill, result, fullPlan);
  drawWatermark(context, logicalHeight);
  if (scale < 1) {
    context.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Gambar PNG tidak berhasil dibuat. Coba browser lain jika struk terlalu panjang.")), "image/png");
  });
  return { blob, width, height };
}

export function receiptFileName(bill: BillDraft, result: BillCalculation, selection: ReceiptSelection): string {
  const name = selection === "full" ? billTitle(bill) : result.people.find((person) => person.id === selection)?.name || "personal";
  const slug = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "bill";
  return `splitdulu-${slug}.png`;
}

export function downloadReceipt(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function shareReceipt(blob: Blob, fileName: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const files = [new File([blob], fileName, { type: "image/png" })];
  let canShare = false;
  try {
    canShare = typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files });
  } catch {
    canShare = false;
  }
  if (canShare) {
    try {
      await navigator.share({ files, title: "Struk SplitDulu" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  downloadReceipt(blob, fileName);
  return "downloaded";
}
