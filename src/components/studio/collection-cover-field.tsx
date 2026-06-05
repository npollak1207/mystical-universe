"use client";

import { useRef, useState } from "react";
import { uploadImageToMedia } from "@/lib/upload";

const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

/**
 * Cover-image field for the collection form. Uploads the chosen file to the
 * `media` bucket (under `collections/`) and carries the resulting public URL in
 * a hidden `coverImageUrl` input, so the existing `saveCollection` action is
 * unchanged. Mirrors the banner uploader in profile-editor.tsx.
 */
export function CollectionCoverField({ defaultUrl = "" }: { defaultUrl?: string }) {
  const [url, setUrl] = useState(defaultUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    const { url: uploaded, error: err } = await uploadImageToMedia(file, "collections");
    setBusy(false);
    if (err) setError(err);
    else if (uploaded) setUrl(uploaded);
    e.target.value = "";
  }

  return (
    <div className="sm:col-span-2">
      <span className={label}>Cover image</span>
      <input type="hidden" name="coverImageUrl" value={url} />
      <div
        className="relative flex h-36 items-end overflow-hidden rounded-xl border border-line bg-panel2 bg-cover bg-center"
        style={url ? { backgroundImage: `url(${url})` } : undefined}
      >
        <div className="m-3 flex gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="rounded-full bg-panel/90 px-3 py-1.5 text-xs font-medium text-[#cdcdd4] hover:text-accent-bright disabled:opacity-60"
          >
            {busy ? "Uploading…" : url ? "Replace image" : "Upload image"}
          </button>
          {url && (
            <button
              type="button"
              onClick={() => setUrl("")}
              className="rounded-full bg-panel/90 px-3 py-1.5 text-xs font-medium text-muted hover:text-accent-bright"
            >
              Remove
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
      {error && <p className="mt-1 text-sm text-accent-bright">Upload failed: {error}</p>}
    </div>
  );
}
