"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPost } from "@/lib/actions/posts";
import { searchUsers, type UserHit } from "@/lib/actions/search";
import { unfurl, type LinkPreview } from "@/lib/actions/unfurl";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Film, FileText, ImageIcon, Poll } from "@/components/icons";
import { TitleAutocomplete } from "@/components/title-autocomplete";
import { Avatar } from "@/components/avatar";

const MAX = 5000;
const DRAFT_KEY = "mu_post_draft";

async function uploadImage(file: File): Promise<string | null> {
  const supabase = createSupabaseBrowserClient();
  const safe = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const path = `posts/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { upsert: false });
  if (error) return null;
  return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
}

export function PostComposer({
  titles,
  parentId,
  attachTitle,
  attachArticle,
  episodeMode = false,
  placeholder = "What are you watching?",
  onPosted,
  autoFocus = false,
}: {
  titles: { id: string; name: string }[];
  parentId?: string;
  attachTitle?: { id: string; name: string };
  attachArticle?: { id: string; title: string };
  episodeMode?: boolean;
  placeholder?: string;
  onPosted?: () => void;
  autoFocus?: boolean;
}) {
  // The main feed composer persists a draft; contextual ones (reply/share) don't.
  const persistDraft = !parentId && !attachTitle && !attachArticle;
  const [body, setBody] = useState(() =>
    persistDraft && typeof window !== "undefined" ? localStorage.getItem(DRAFT_KEY) ?? "" : "",
  );
  const [season, setSeason] = useState("");
  const [episode, setEpisode] = useState("");
  const [titleId, setTitleId] = useState(attachTitle?.id ?? "");
  const [images, setImages] = useState<string[]>([]);
  const [link, setLink] = useState<LinkPreview | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const dismissedLinks = useRef<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollOptions, setPollOptions] = useState<string[] | null>(null);
  const [pending, startTransition] = useTransition();

  // @mention autocomplete
  const [hits, setHits] = useState<UserHit[]>([]);
  const [hitIndex, setHitIndex] = useState(0);
  const mentionStart = useRef<number | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  const pollReady = !pollOptions || pollOptions.filter((o) => o.trim()).length >= 2;
  const canPost =
    (body.trim() || titleId || images.length > 0 || attachArticle || link) &&
    pollReady &&
    !pending &&
    body.length <= MAX;

  function saveDraft(next: string) {
    if (!persistDraft) return;
    if (next.trim()) localStorage.setItem(DRAFT_KEY, next);
    else localStorage.removeItem(DRAFT_KEY);
  }

  function onBodyChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const val = e.target.value;
    setBody(val);
    saveDraft(val);

    // Detect an @mention token immediately before the caret.
    const caret = e.target.selectionStart ?? val.length;
    const m = val.slice(0, caret).match(/(?:^|\s)@(\w{0,30})$/);
    if (m) {
      mentionStart.current = caret - m[1].length - 1; // position of '@'
      const q = m[1];
      if (searchTimer.current) clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(async () => {
        const res = await searchUsers(q || "");
        setHits(res);
        setHitIndex(0);
      }, 180);
    } else {
      mentionStart.current = null;
      setHits([]);
    }
  }

  function pickMention(u: UserHit) {
    const ta = bodyRef.current;
    const start = mentionStart.current;
    if (!ta || start === null) return;
    const caret = ta.selectionStart;
    const next = body.slice(0, start) + `@${u.username} ` + body.slice(caret);
    setBody(next);
    saveDraft(next);
    setHits([]);
    mentionStart.current = null;
    const pos = start + u.username.length + 2;
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(pos, pos);
    });
  }

  function onBodyKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (hits.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setHitIndex((i) => (i + 1) % hits.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setHitIndex((i) => (i - 1 + hits.length) % hits.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pickMention(hits[hitIndex]); return; }
      if (e.key === "Escape") { setHits([]); return; }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canPost) {
      e.preventDefault();
      submit();
    }
  }

  function submit() {
    setError(null);
    const fd = new FormData();
    fd.set("body", body);
    fd.set("titleId", titleId);
    for (const u of images) fd.append("imageUrls", u);
    if (link) {
      fd.set("linkUrl", link.url);
      fd.set("linkTitle", link.title);
      fd.set("linkDescription", link.description);
      fd.set("linkImage", link.image);
    }
    if (parentId) fd.set("parentId", parentId);
    if (attachArticle) fd.set("articleId", attachArticle.id);
    if (season) fd.set("season", season);
    if (episode) fd.set("episode", episode);
    if (pollOptions) for (const o of pollOptions) if (o.trim()) fd.append("pollOption", o.trim());
    startTransition(async () => {
      const res = await createPost(undefined, fd);
      if (res?.error) setError(res.error);
      else {
        setBody("");
        setTitleId("");
        setImages([]);
        setLink(null);
        setPollOptions(null);
        setSeason("");
        setEpisode("");
        setHits([]);
        if (persistDraft) localStorage.removeItem(DRAFT_KEY);
        router.refresh();
        onPosted?.();
      }
    });
  }

  async function doUpload(file: File | undefined | null) {
    if (!file || !file.type.startsWith("image/")) return;
    if (images.length >= 4) return;
    setUploading(true);
    const url = await uploadImage(file);
    setUploading(false);
    if (url) setImages((prev) => (prev.length < 4 ? [...prev, url] : prev));
    else setError("Image upload failed.");
  }

  // On blur, unfurl the first link in the body into a preview card.
  function detectLink() {
    if (link) return;
    const m = body.match(/https?:\/\/[^\s]+/);
    if (!m) return;
    const url = m[0];
    if (dismissedLinks.current.has(url)) return;
    setLinkLoading(true);
    unfurl(url).then((res) => {
      setLinkLoading(false);
      if (res.preview && (res.preview.title || res.preview.image)) setLink(res.preview);
    });
  }

  async function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const img = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
    if (img) {
      e.preventDefault();
      await doUpload(img.getAsFile());
    }
  }
  async function onDrop(e: React.DragEvent<HTMLTextAreaElement>) {
    const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith("image/"));
    if (file) {
      e.preventDefault();
      await doUpload(file);
    }
  }

  const overLimit = body.length > MAX;

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <div className="relative">
        <textarea
          ref={bodyRef}
          value={body}
          onChange={onBodyChange}
          onKeyDown={onBodyKeyDown}
          onPaste={onPaste}
          onDrop={onDrop}
          onBlur={detectLink}
          placeholder={placeholder}
          autoFocus={autoFocus}
          rows={parentId ? 2 : 3}
          className="w-full resize-none bg-transparent text-snow placeholder:text-muted/60 focus:outline-none"
        />
        {hits.length > 0 && (
          <ul className="absolute z-30 mt-1 w-64 overflow-hidden rounded-xl border border-line bg-panel2 p-1 shadow-xl">
            {hits.map((u, i) => (
              <li key={u.username}>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); pickMention(u); }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${i === hitIndex ? "bg-accent/10 text-accent-bright" : "text-snow hover:bg-accent/10"}`}
                >
                  <Avatar name={u.display_name} src={u.avatar_url} size={22} />
                  <span className="truncate">{u.display_name} <span className="text-muted">@{u.username}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pollOptions && (
        <div className="mt-2 space-y-2">
          {pollOptions.map((opt, i) => (
            <input
              key={i}
              value={opt}
              onChange={(e) => setPollOptions((prev) => prev!.map((o, j) => (j === i ? e.target.value : o)))}
              placeholder={`Option ${i + 1}`}
              maxLength={80}
              className="w-full rounded-lg border border-line bg-panel2 px-3 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
            />
          ))}
          <div className="flex gap-3 text-xs">
            {pollOptions.length < 4 && (
              <button type="button" onClick={() => setPollOptions((p) => [...p!, ""])} className="text-accent-bright hover:underline">
                + Add option
              </button>
            )}
            <button type="button" onClick={() => setPollOptions(null)} className="text-muted hover:text-gold">
              Remove poll
            </button>
          </div>
        </div>
      )}

      {images.length > 0 && (
        <div className={`mt-2 grid gap-2 ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {images.map((u, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" className="h-40 w-full rounded-xl border border-line object-cover" />
              <button type="button" onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))} className="absolute right-2 top-2 rounded-full bg-night/80 px-2 py-0.5 text-xs text-snow">
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {linkLoading && !link && <p className="mt-2 text-xs text-muted">Loading link preview…</p>}
      {link && (
        <div className="relative mt-2 flex gap-3 overflow-hidden rounded-xl border border-line">
          {link.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={link.image} alt="" className="h-20 w-28 flex-none object-cover" />
          )}
          <div className="min-w-0 flex-1 py-2 pr-8">
            <p className="truncate text-sm font-semibold text-snow">{link.title || link.url}</p>
            {link.description && <p className="line-clamp-2 text-xs text-muted">{link.description}</p>}
            <p className="truncate text-[11px] text-muted">{new URL(link.url).hostname}</p>
          </div>
          <button
            type="button"
            onClick={() => { dismissedLinks.current.add(link.url); setLink(null); }}
            className="absolute right-2 top-2 rounded-full bg-night/80 px-2 py-0.5 text-xs text-snow"
          >
            ✕
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {attachArticle ? (
          <span className="inline-flex max-w-[16rem] items-center gap-1.5 truncate rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent-bright">
            <FileText className="h-4 w-4 flex-none" /> <span className="truncate">{attachArticle.title}</span>
          </span>
        ) : attachTitle ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent-bright">
            <Film className="h-4 w-4" /> {attachTitle.name}
          </span>
        ) : (
          <TitleAutocomplete titles={titles} value={titleId} onChange={setTitleId} />
        )}

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading || images.length >= 4}
          className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60"
        >
          <ImageIcon className="h-4 w-4" /> {uploading ? "Uploading…" : images.length > 0 ? `Image (${images.length}/4)` : "Image"}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { doUpload(e.target.files?.[0]); e.target.value = ""; }} />

        {episodeMode && (
          <span className="flex items-center gap-1 text-sm text-muted">
            <input value={season} onChange={(e) => setSeason(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="S" inputMode="numeric" className="w-10 rounded-lg border border-line bg-panel2 px-2 py-1.5 text-center text-snow focus:border-accent focus:outline-none" />
            <input value={episode} onChange={(e) => setEpisode(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="E" inputMode="numeric" className="w-12 rounded-lg border border-line bg-panel2 px-2 py-1.5 text-center text-snow focus:border-accent focus:outline-none" />
          </span>
        )}

        <button
          type="button"
          onClick={() => setPollOptions((p) => (p ? null : ["", ""]))}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
            pollOptions ? "border-accent/50 bg-accent/10 text-accent-bright" : "border-line text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
          }`}
        >
          <Poll className="h-4 w-4" /> Poll
        </button>

        <div className="ml-auto flex items-center gap-3">
          {body.length > MAX - 200 && (
            <span className={`text-xs tabular-nums ${overLimit ? "text-gold" : "text-muted"}`}>{MAX - body.length}</span>
          )}
          <button type="button" onClick={submit} disabled={!canPost} className="btn-neon px-5 py-1.5 text-sm disabled:opacity-40">
            {pending ? "Posting…" : parentId ? "Reply" : "Post"}
          </button>
        </div>
      </div>

      {error && <p className="mt-2 text-sm text-gold">{error}</p>}
    </div>
  );
}
