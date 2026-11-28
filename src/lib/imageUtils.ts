export interface DecodedImageInfo {
  bytes: Uint8Array;
  type: "png" | "jpg" | "gif" | "bmp";
  width: number;
  height: number;
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Reads intrinsic pixel width & height directly from PNG, JPEG, GIF, or BMP binary headers.
 * Prevents aspect-ratio distortion when exporting images and logos to DOCX.
 */
export function parseImageHeaderDimensions(
  bytes: Uint8Array,
  type: "png" | "jpg" | "gif" | "bmp"
): { width: number; height: number } | null {
  try {
    if (type === "png" && bytes.length >= 24) {
      // PNG signature (8 bytes) + IHDR length (4) + 'IHDR' (4) + width (4 BE) + height (4 BE)
      if (
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
      ) {
        const view = new DataView(
          bytes.buffer,
          bytes.byteOffset,
          bytes.byteLength
        );
        const width = view.getUint32(16, false);
        const height = view.getUint32(20, false);
        if (width > 0 && height > 0) return { width, height };
      }
    }

    if (type === "gif" && bytes.length >= 10) {
      const view = new DataView(
        bytes.buffer,
        bytes.byteOffset,
        bytes.byteLength
      );
      const width = view.getUint16(6, true);
      const height = view.getUint16(8, true);
      if (width > 0 && height > 0) return { width, height };
    }

    if (type === "bmp" && bytes.length >= 26) {
      const view = new DataView(
        bytes.buffer,
        bytes.byteOffset,
        bytes.byteLength
      );
      const width = Math.abs(view.getInt32(18, true));
      const height = Math.abs(view.getInt32(22, true));
      if (width > 0 && height > 0) return { width, height };
    }

    if (type === "jpg" && bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = bytes[offset + 1];
        // Skip padding 0xFF bytes
        if (marker === 0xff) {
          offset++;
          continue;
        }
        // Standalone markers without length
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
        if (segLen < 2 || offset + 2 + segLen > bytes.length) break;

        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof && offset + 8 < bytes.length) {
          const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
          const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
          if (width > 0 && height > 0) return { width, height };
        }
        offset += 2 + segLen;
      }
    }
  } catch {
    // Fallback if malformed binary
  }
  return null;
}

export function decodeDataUrlImage(dataUrl: string): DecodedImageInfo | null {
  const match = /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mimeSub = match[1].toLowerCase();
  const base64 = match[2];
  const type: "png" | "jpg" | "gif" | "bmp" =
    mimeSub === "jpeg" || mimeSub === "jpg"
      ? "jpg"
      : mimeSub === "gif"
        ? "gif"
        : mimeSub === "bmp"
          ? "bmp"
          : "png";

  const bytes = base64ToBytes(base64);
  const dims = parseImageHeaderDimensions(bytes, type) || {
    width: 400,
    height: 300,
  };
  return {
    bytes,
    type,
    width: dims.width,
    height: dims.height,
  };
}

/**
 * Downscales and compresses large uploaded images in the browser so drafts stay well within localStorage quota
 * while remaining sharp for A4 print export.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDimensionPx = 1400,
  jpegQuality = 0.84
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Gagal membaca file gambar"));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined" || file.size < 180 * 1024) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve(rawDataUrl);
        return;
      }
      const scale = Math.min(1, maxDimensionPx / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const isPng = file.type === "image/png";
      // Keep PNG if small enough after resize (preserves transparent campus logos); otherwise encode JPEG
      if (isPng && targetW <= 600 && targetH <= 600) {
        const pngUrl = canvas.toDataURL("image/png");
        if (pngUrl.length < 700_000) {
          resolve(pngUrl);
          return;
        }
      }
      const compressed = canvas.toDataURL(
        isPng ? "image/png" : "image/jpeg",
        jpegQuality
      );
      if (compressed.length > 900_000) {
        // Fill white background and convert oversized PNG photos to compact JPEG
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, targetW, targetH);
        resolve(canvas.toDataURL("image/jpeg", jpegQuality));
        return;
      }
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
