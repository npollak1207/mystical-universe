/**
 * Client-side image optimization for uploads. Decodes the file, downscales it
 * to a sane max width, and re-encodes as WebP — so we store lean, fast-loading
 * images instead of multi-megabyte originals. No server/sharp dependency.
 *
 * GIFs (animation) and SVGs (vector) are left untouched; anything that fails to
 * decode falls back to the original file at the call site.
 */

export type Optimized = { blob: Blob; type: string; ext: string; width: number; height: number };

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement | null> {
  if (typeof window !== "undefined" && "createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through to <img> */
    }
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export async function optimizeImage(file: File, maxWidth = 1600, quality = 0.82): Promise<Optimized | null> {
  if (typeof document === "undefined") return null;
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") return null;

  const bitmap = await loadBitmap(file);
  if (!bitmap) return null;

  const bw = (bitmap as HTMLImageElement).naturalWidth || (bitmap as ImageBitmap).width;
  const bh = (bitmap as HTMLImageElement).naturalHeight || (bitmap as ImageBitmap).height;
  if (!bw || !bh) return null;

  const scale = Math.min(1, maxWidth / bw);
  const w = Math.max(1, Math.round(bw * scale));
  const h = Math.max(1, Math.round(bh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(bitmap as CanvasImageSource, 0, 0, w, h);
  if ("close" in bitmap) (bitmap as ImageBitmap).close();

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", quality));
  if (!blob) return null;

  // If WebP somehow came out larger than the source (tiny images), keep source.
  if (blob.size >= file.size && scale === 1) return null;

  return { blob, type: "image/webp", ext: "webp", width: w, height: h };
}
