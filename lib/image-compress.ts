const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.86;
const MAX_UPLOAD_BYTES = 3_500_000;

async function decodeImage(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gambar struk tidak dapat dibuka. Gunakan format JPG, PNG, atau WebP."));
    img.src = url;
  });

  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    draw: (ctx, w, h) => ctx.drawImage(image, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(url),
  };
}

export async function compressReceiptImage(file: File): Promise<File> {
  const allowedDirect = ["image/jpeg", "image/png", "image/webp"];
  if (!file.type.startsWith("image/")) {
    throw new Error("Pilih file gambar struk (JPG, PNG, atau WebP).");
  }

  // Small already-compatible images can pass through fast without re-encoding if under 900 KB
  if (allowedDirect.includes(file.type) && file.size > 0 && file.size <= 900_000) {
    return file;
  }

  const decoded = await decodeImage(file);
  try {
    const largest = Math.max(decoded.width, decoded.height);
    const scale = largest > MAX_DIMENSION ? MAX_DIMENSION / largest : 1;
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Browser tidak mendukung pemrosesan gambar.");

    // White background prevents transparent PNGs from turning black in JPEG
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, width, height);
    decoded.draw(context, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Gagal mengompres foto struk."))),
        "image/jpeg",
        JPEG_QUALITY,
      );
    });

    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error("Ukuran foto terlalu besar. Coba ambil foto lebih dekat atau crop bagian struk saja.");
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "struk";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } finally {
    decoded.cleanup();
  }
}
