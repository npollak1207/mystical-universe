"use client";

import { useRef, useState } from "react";
import { uploadImageToMedia } from "@/lib/upload";

/** Server icon uploader → carries the public URL in a hidden `iconUrl` input. */
export function ServerIconField({ defaultUrl = "" }: { defaultUrl?: string }) {
  const [url, setUrl] = useState(defaultUrl);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    const { url: uploaded } = await uploadImageToMedia(file, "servers");
    setBusy(false);
    e.target.value = "";
    if (uploaded) setUrl(uploaded);
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-[#cdcdd4]">Server icon</span>
      <input type="hidden" name="iconUrl" value={url} />
      <div className="flex items-center gap-4">
        <div
          className="grid h-16 w-16 place-items-center overflow-hidden rounded-2xl border border-line bg-panel2 bg-cover bg-center text-muted"
          style={url ? { backgroundImage: `url(${url})` } : undefined}
        >
          {!url && "🪐"}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="rounded-full border border-line px-4 py-2 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60"
          >
            {busy ? "Uploading…" : url ? "Replace icon" : "Upload icon"}
          </button>
          {url && (
            <button type="button" onClick={() => setUrl("")} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted hover:border-accent hover:text-accent-bright">
              Remove
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
    </div>
  );
}
