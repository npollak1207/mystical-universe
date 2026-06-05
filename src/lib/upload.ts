"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { optimizeImage } from "@/lib/image-optimize";

/**
 * Upload an image to the `media` bucket, WebP-optimized in the browser first
 * (falls back to the original for GIF/SVG or if optimization fails). Shared by
 * the article editor's hero/inline uploads and the build palette's image block.
 */
export async function uploadImageToMedia(
  file: File,
  prefix = "articles",
): Promise<{ url?: string; error?: string }> {
  const supabase = createSupabaseBrowserClient();
  const opt = await optimizeImage(file).catch(() => null);
  const body: Blob = opt?.blob ?? file;
  const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const ext = opt?.ext ?? file.name.match(/\.([a-zA-Z0-9]+)$/)?.[1] ?? "bin";
  const path = `${prefix}/${Date.now()}-${base}.${ext}`;
  const { error } = await supabase.storage
    .from("media")
    .upload(path, body, { upsert: false, contentType: opt?.type ?? file.type });
  if (error) return { error: error.message };
  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return { url: data.publicUrl };
}
