"use client";

import { useActionState, useRef, useState } from "react";
import { updateProfile, type ProfileFormState } from "@/lib/actions/profile";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Avatar } from "@/components/avatar";
import type { Profile, ProfileLink } from "@/lib/database.types";

const inputCls =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const labelCls = "mb-1 block text-sm font-medium text-[#cdcdd4]";

async function uploadAvatar(file: File): Promise<{ url?: string; error?: string }> {
  const supabase = createSupabaseBrowserClient();
  const safe = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const path = `avatars/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { upsert: false });
  if (error) return { error: error.message };
  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return { url: data.publicUrl };
}

export function ProfileEditor({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(updateProfile, undefined);

  const [avatar, setAvatar] = useState(profile.avatar_url ?? "");
  const [banner, setBanner] = useState(profile.banner_url ?? "");
  const [links, setLinks] = useState<ProfileLink[]>(
    profile.links.length ? profile.links : [{ label: "", url: "" }],
  );
  const [busy, setBusy] = useState<null | "avatar" | "banner">(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>, which: "avatar" | "banner") {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(which);
    setUploadError(null);
    const { url, error } = await uploadAvatar(file);
    setBusy(null);
    if (error) setUploadError(error);
    else if (url) (which === "avatar" ? setAvatar : setBanner)(url);
    e.target.value = "";
  }

  function setLink(i: number, patch: Partial<ProfileLink>) {
    setLinks((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  return (
    <form action={action} className="space-y-6">
      {/* Banner */}
      <div>
        <span className={labelCls}>Banner</span>
        <div
          className="relative flex h-32 items-end overflow-hidden rounded-2xl border border-line bg-[image:var(--brand-gradient)] bg-cover bg-center"
          style={banner ? { backgroundImage: `url(${banner})` } : undefined}
        >
          <input type="hidden" name="bannerUrl" value={banner} />
          <div className="m-3 flex gap-2">
            <button
              type="button"
              onClick={() => bannerRef.current?.click()}
              disabled={busy === "banner"}
              className="rounded-full bg-panel/90 px-3 py-1.5 text-xs font-medium text-[#cdcdd4] hover:text-accent-bright disabled:opacity-60"
            >
              {busy === "banner" ? "Uploading…" : "Upload banner"}
            </button>
            {banner && (
              <button
                type="button"
                onClick={() => setBanner("")}
                className="rounded-full bg-panel/90 px-3 py-1.5 text-xs font-medium text-muted hover:text-accent-bright"
              >
                Remove
              </button>
            )}
          </div>
          <input ref={bannerRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e, "banner")} />
        </div>
      </div>

      {/* Avatar */}
      <div className="flex items-center gap-4">
        <Avatar name={profile.display_name} src={avatar || null} size={72} />
        <input type="hidden" name="avatarUrl" value={avatar} />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => avatarRef.current?.click()}
            disabled={busy === "avatar"}
            className="rounded-full border border-line px-4 py-2 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60"
          >
            {busy === "avatar" ? "Uploading…" : "Upload avatar"}
          </button>
          {avatar && (
            <button
              type="button"
              onClick={() => setAvatar("")}
              className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted hover:border-accent hover:text-accent-bright"
            >
              Remove
            </button>
          )}
          <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e, "avatar")} />
        </div>
      </div>
      {uploadError && <p className="text-sm text-accent-bright">Upload failed: {uploadError}</p>}

      <div>
        <label className={labelCls} htmlFor="displayName">Display name</label>
        <input id="displayName" name="displayName" defaultValue={profile.display_name} required className={inputCls} />
        {state?.fieldErrors?.displayName && (
          <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.displayName[0]}</p>
        )}
      </div>

      <div>
        <label className={labelCls} htmlFor="bio">Bio</label>
        <textarea id="bio" name="bio" rows={3} maxLength={400} defaultValue={profile.bio ?? ""} className={inputCls} />
        {state?.fieldErrors?.bio && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.bio[0]}</p>}
      </div>

      <div>
        <span className={labelCls}>Links</span>
        <div className="space-y-2">
          {links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input
                name="linkLabel"
                value={l.label}
                onChange={(e) => setLink(i, { label: e.target.value })}
                placeholder="Label (e.g. Twitter)"
                className={`${inputCls} sm:w-44`}
              />
              <input
                name="linkUrl"
                value={l.url}
                onChange={(e) => setLink(i, { url: e.target.value })}
                placeholder="https://…"
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => setLinks((prev) => prev.filter((_, idx) => idx !== i))}
                className="shrink-0 rounded-xl border border-line px-3 text-muted hover:border-accent hover:text-accent-bright"
                aria-label="Remove link"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setLinks((prev) => [...prev, { label: "", url: "" }])}
          className="mt-2 text-sm font-medium text-accent-bright hover:text-accent-bright"
        >
          + Add link
        </button>
      </div>

      {state?.error && <p className="text-sm text-accent-bright">{state.error}</p>}
      <div className="flex items-center gap-3 border-t border-line pt-5">
        <button type="submit" disabled={pending} className="btn-neon px-5 py-2.5 text-sm disabled:opacity-60">
          {pending ? "Saving…" : "Save profile"}
        </button>
        {state?.ok && <span className="text-sm font-medium text-accent-bright">Saved ✓</span>}
      </div>
    </form>
  );
}
