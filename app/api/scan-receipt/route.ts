import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

import {
  DEFAULT_GEMINI_MODEL,
  normalizeScannedReceipt,
  RECEIPT_SCAN_JSON_SCHEMA,
  RECEIPT_SCAN_SYSTEM_INSTRUCTION,
  RECEIPT_SCAN_USER_PROMPT,
  reconcileScannedReceipt,
} from "@/lib/receipt-scan";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX_REQUESTS = 10;

const rateLimitBuckets = new Map<string, number[]>();

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkRateLimit(ip: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
  // Periodic pruning to avoid unbounded memory growth on long-lived servers
  if (rateLimitBuckets.size > 500) {
    for (const [key, timestamps] of rateLimitBuckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) rateLimitBuckets.delete(key);
      else rateLimitBuckets.set(key, fresh);
    }
  }

  const existing = (rateLimitBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (existing.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = existing[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    rateLimitBuckets.set(ip, existing);
    return { allowed: false, retryAfterSeconds };
  }

  existing.push(now);
  rateLimitBuckets.set(ip, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

function hasValidImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 12) return false;
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/webp") {
    return (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    );
  }
  return false;
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1] : trimmed;
  return JSON.parse(candidate);
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Fitur scan struk AI belum aktif di server (GEMINI_API_KEY belum diatur). Kamu tetap bisa input bill secara manual." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rate = checkRateLimit(getClientIp(request));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan scan struk. Coba lagi beberapa menit lagi." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rate.retryAfterSeconds),
        },
      },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format unggahan tidak valid. Kirim foto struk sebagai form-data." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const file = formData.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Foto struk tidak ditemukan. Pilih gambar terlebih dahulu." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Format gambar belum didukung. Gunakan foto JPG, PNG, atau WebP." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Ukuran foto terlalu besar (maksimal 4 MB). Coba crop atau kompres foto struk." },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidImageMagicBytes(buffer, file.type)) {
    return NextResponse.json(
      { error: "File gambar rusak atau formatnya tidak sesuai." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create(
      {
        model,
        store: false,
        system_instruction: RECEIPT_SCAN_SYSTEM_INSTRUCTION,
        input: [
          {
            type: "user_input",
            content: [
              { type: "text", text: RECEIPT_SCAN_USER_PROMPT },
              {
                type: "image",
                data: buffer.toString("base64"),
                mime_type: file.type as "image/jpeg" | "image/png" | "image/webp",
              },
            ],
          },
        ],
        generation_config: {
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: RECEIPT_SCAN_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      },
      {
        timeout_ms: 50_000,
      },
    );

    const outputText = interaction.output_text;
    if (!outputText) {
      return NextResponse.json(
        { error: "AI tidak mengembalikan hasil pembacaan. Coba ulangi scan dengan foto lebih terang." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    let parsed: unknown;
    try {
      parsed = extractJsonObject(outputText);
    } catch {
      return NextResponse.json(
        { error: "Hasil pembacaan AI tidak berformat JSON yang valid. Coba scan ulang." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    const receipt = normalizeScannedReceipt(parsed);
    if (!receipt.isReceipt) {
      return NextResponse.json(
        {
          error: receipt.warnings[0] || "Gambar tidak terbaca sebagai struk. Pastikan struk terlihat utuh dan jelas.",
          warnings: receipt.warnings,
        },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    }

    const reconciliation = reconcileScannedReceipt(receipt);
    return NextResponse.json(
      { receipt, reconciliation },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (caught: unknown) {
    const status = typeof caught === "object" && caught !== null && "status" in caught
      ? Number((caught as { status?: unknown }).status)
      : undefined;
    const message = caught instanceof Error ? caught.message : "Unknown error";
    console.error(`[scan-receipt] Gemini API error (${status ?? "no-status"}): ${message}`);

    const errorName = caught instanceof Error ? caught.name : "";
    if (
      errorName === "APIConnectionTimeoutError" ||
      errorName === "RequestTimeoutError" ||
      errorName === "TimeoutError" ||
      errorName === "AbortError"
    ) {
      return NextResponse.json(
        { error: "Pembacaan struk terlalu lama (timeout). Coba foto ulang dengan ukuran lebih ringkas." },
        { status: 504, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (status === 429) {
      return NextResponse.json(
        { error: "Kuota AI sedang penuh sementara. Tunggu sebentar atau lanjut input manual." },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (status === 401 || status === 403) {
      return NextResponse.json(
        { error: "Konfigurasi GEMINI_API_KEY di server tidak valid atau ditolak." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { error: "Gagal memproses foto struk dengan AI. Coba lagi atau lanjut input manual." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
