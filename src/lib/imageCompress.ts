/**
 * Client-side image compression for selfie / logo uploads.
 *
 * Phone cameras produce multi-MB photos; storing those as base64 data-URLs
 * bloats every workspace payload. This resizes on a canvas and re-encodes
 * until the result is at or under `maxBytes` (default ~300KB), matching the
 * server-side cap enforced in supabaseStore.assertImageDataUrl.
 */

export interface CompressImageOptions {
  /** Target ceiling for the encoded image size in bytes. Default 300_000. */
  maxBytes?: number;
  /** Longest edge in pixels after resize. Default 1280. */
  maxDimension?: number;
  /**
   * "jpeg" always (selfies). "auto" keeps PNG (logos with transparency),
   * shrinking dimensions first and only falling back to JPEG on white if
   * PNG still exceeds the cap.
   */
  format?: "jpeg" | "auto";
}

const DEFAULT_MAX_BYTES = 300_000;

function dataUrlByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

async function loadBitmap(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to <img> decoding (e.g. HEIC on some browsers).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("IMAGE_DECODE_FAILED"));
      el.src = url;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      close: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/**
 * Compress an image File to a data-URL of at most ~maxBytes.
 * Throws Error("NOT_AN_IMAGE" | "IMAGE_DECODE_FAILED" | "IMAGE_TOO_LARGE").
 */
export async function compressImageFile(file: File, options: CompressImageOptions = {}): Promise<string> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxDimension = options.maxDimension ?? 1280;
  const format = options.format ?? "jpeg";

  if (!file.type.startsWith("image/")) {
    throw new Error("NOT_AN_IMAGE");
  }

  const source = await loadBitmap(file);
  try {
    if (!source.width || !source.height) throw new Error("IMAGE_DECODE_FAILED");

    const keepPng = format === "auto" && file.type === "image/png";
    let scale = Math.min(1, maxDimension / Math.max(source.width, source.height));

    // Shrink dimensions until it fits; JPEG also steps quality down first.
    for (let attempt = 0; attempt < 8; attempt++) {
      const w = Math.max(1, Math.round(source.width * scale));
      const h = Math.max(1, Math.round(source.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("IMAGE_DECODE_FAILED");

      if (keepPng && attempt < 5) {
        source.draw(ctx, w, h);
        const png = canvas.toDataURL("image/png");
        if (dataUrlByteLength(png) <= maxBytes) return png;
      } else {
        // JPEG has no alpha: composite on white so transparent logos
        // do not turn black.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        source.draw(ctx, w, h);
        for (const quality of [0.82, 0.7, 0.58, 0.45]) {
          const jpeg = canvas.toDataURL("image/jpeg", quality);
          if (dataUrlByteLength(jpeg) <= maxBytes) return jpeg;
        }
      }
      scale *= 0.75;
    }
    throw new Error("IMAGE_TOO_LARGE");
  } finally {
    source.close();
  }
}
