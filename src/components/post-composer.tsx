"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPost } from "@/lib/actions/posts";
import { searchUsers, type UserHit } from "@/lib/actions/search";
import { unfurl, type LinkPreview } from "@/lib/actions/unfurl";
import { gifEnabled, type GifHit } from "@/lib/actions/gifs";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Film, FileText, ImageIcon, Poll, Smile, Gif, Clock, Globe, Video, Plus } from "@/components/icons";
import { TitleAutocomplete } from "@/components/title-autocomplete";
import { EmojiPicker } from "@/components/emoji-picker";
import { GifPicker } from "@/components/gif-picker";
import { Avatar } from "@/components/avatar";

const MAX = 5000;
const DRAFT_KEY = "mu_post_draft";
const MAX_VIDEO_MB = 50;

type ReplyScope = "everyone" | "following" | "mentioned";
const SCOPES: { value: ReplyScope; label: string }[] = [
  { value: "everyone", label: "Everyone can reply" },
  { value: "following", label: "Accounts you follow" },
  { value: "mentioned", label: "Only accounts you mention" },
];

async function uploadToMedia(file: File): Promise<string | null> {
  const supabase = createSupabaseBrowserClient();
  const safe = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const path = `posts/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { upsert: false });
  if (error) return null;
  return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
}

/** Circular character-count indicator, X-style. */
function CharRing({ count, max }: { count: number; max: number }) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const pct = Math.min(count / max, 1);
  const remaining = max - count;
  const over = remaining < 0;
  const near = remaining <= 200;
  const color = over ? "#e0566b" : near ? "var(--gold, #d9a441)" : "var(--accent, #a78bfa)";
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: 26, height: 26 }}>
      <svg width="26" height="26" viewBox="0 0 26 26" className="-rotate-90">
        <circle cx="13" cy="13" r={r} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-line" />
        <circle
          cx="13"
          cy="13"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      {near && (
        <span className={`absolute text-[10px] tabular-nums ${over ? "text-[#e0566b]" : "text-muted"}`}>
          {remaining}
        </span>
      )}
    </span>
  );
}

/** Wraps a control so a label tooltip appears above it on hover/focus. */
function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute -top-9 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-night px-2 py-1 text-xs text-snow opacity-0 shadow-lg transition-opacity duration-100 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100"
      >
        {label}
      </span>
    </span>
  );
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
  const isReply = Boolean(parentId);
  // The main feed composer persists a draft; contextual ones (reply/share) don't.
  const persistDraft = !parentId && !attachTitle && !attachArticle;
  const [body, setBody] = useState(() =>
    persistDraft && typeof window !== "undefined" ? localStorage.getItem(DRAFT_KEY) ?? "" : "",
  );
  const [season, setSeason] = useState("");
  const [episode, setEpisode] = useState("");
  const [titleId, setTitleId] = useState(attachTitle?.id ?? "");
  const [images, setImages] = useState<string[]>([]);
  const [imageAlts, setImageAlts] = useState<string[]>([]);
  const [altEditing, setAltEditing] = useState<number | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [link, setLink] = useState<LinkPreview | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const dismissedLinks = useRef<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollOptions, setPollOptions] = useState<string[] | null>(null);
  const [segments, setSegments] = useState<string[]>([]); // extra thread posts after the root
  const [scheduleAt, setScheduleAt] = useState<string>(""); // datetime-local value
  const [showSchedule, setShowSchedule] = useState(false);
  const [replyScope, setReplyScope] = useState<ReplyScope>("everyone");
  const [showScope, setShowScope] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [gifOn, setGifOn] = useState(false);
  const [pending, startTransition] = useTransition();

  // @mention autocomplete
  const [hits, setHits] = useState<UserHit[]>([]);
  const [hitIndex, setHitIndex] = useState(0);
  const mentionStart = useRef<number | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  useEffect(() => {
    void gifEnabled().then(setGifOn);
  }, []);

  const mediaCount = images.length + (video ? 1 : 0);
  const hasMedia = mediaCount > 0;
  const pollReady = !pollOptions || pollOptions.filter((o) => o.trim()).length >= 2;
  const segmentsValid = segments.every((s) => s.length <= MAX);
  const canPost =
    (body.trim() || titleId || images.length > 0 || video || attachArticle || link) &&
    pollReady &&
    segmentsValid &&
    !pending &&
    !uploading &&
    body.length <= MAX;

  function saveDraft(next: string) {
    if (!persistDraft) return;
    if (next.trim()) localStorage.setItem(DRAFT_KEY, next);
    else localStorage.removeItem(DRAFT_KEY);
  }

  function insertAtCaret(text: string) {
    const ta = bodyRef.current;
    const caret = ta?.selectionStart ?? body.length;
    const next = body.slice(0, caret) + text + body.slice(ta?.selectionEnd ?? caret);
    setBody(next);
    saveDraft(next);
    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      const pos = caret + text.length;
      ta.setSelectionRange(pos, pos);
    });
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
    for (let i = 0; i < images.length; i++) fd.append("imageAlt", imageAlts[i] ?? "");
    if (video) fd.set("videoUrl", video);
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
    if (!isReply) {
      fd.set("replyScope", replyScope);
      if (scheduleAt) {
        const iso = new Date(scheduleAt).toISOString();
        fd.set("publishAt", iso);
      }
      for (const s of segments) if (s.trim()) fd.append("threadSegment", s.trim());
    }
    startTransition(async () => {
      const res = await createPost(undefined, fd);
      if (res?.error) setError(res.error);
      else {
        setBody("");
        setTitleId("");
        setImages([]);
        setImageAlts([]);
        setVideo(null);
        setLink(null);
        setPollOptions(null);
        setSegments([]);
        setScheduleAt("");
        setShowSchedule(false);
        setReplyScope("everyone");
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
    if (video) { setError("Remove the video to add images."); return; }
    if (images.length >= 4) return;
    setUploading(true);
    const url = await uploadToMedia(file);
    setUploading(false);
    if (url) {
      setImages((prev) => (prev.length < 4 ? [...prev, url] : prev));
      setImageAlts((prev) => [...prev, ""]);
    } else setError("Image upload failed. (Are you signed in?)");
  }

  async function doUploadVideo(file: File | undefined | null) {
    if (!file || !file.type.startsWith("video/")) return;
    if (images.length > 0) { setError("Remove images to add a video."); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { setError(`Video must be under ${MAX_VIDEO_MB}MB.`); return; }
    setUploading(true);
    const url = await uploadToMedia(file);
    setUploading(false);
    if (url) setVideo(url);
    else setError("Video upload failed. (Are you signed in?)");
  }

  function addGif(gif: GifHit) {
    if (video) { setError("Remove the video to add a GIF."); return; }
    if (images.length >= 4) return;
    setImages((prev) => [...prev, gif.url]);
    setImageAlts((prev) => [...prev, gif.alt]);
    setShowGif(false);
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

  function removeImage(i: number) {
    setImages((prev) => prev.filter((_, j) => j !== i));
    setImageAlts((prev) => prev.filter((_, j) => j !== i));
    if (altEditing === i) setAltEditing(null);
  }

  const scope = SCOPES.find((s) => s.value === replyScope)!;
  // Round "now" up to the next 5 minutes for the schedule input min.
  const minSchedule = new Date(Date.now() + 5 * 60_000).toISOString().slice(0, 16);

  const toolBtn =
    "inline-flex items-center justify-center rounded-full p-2 text-accent-bright transition hover:bg-accent/10 disabled:opacity-40";

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      {/* Audience selector (top-level posts only) */}
      {!isReply && (
        <div className="relative mb-1">
          <button
            type="button"
            onClick={() => setShowScope((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 px-3 py-1 text-xs font-semibold text-accent-bright hover:bg-accent/10"
          >
            <Globe className="h-3.5 w-3.5" /> {scope.label}
          </button>
          {showScope && (
            <ul className="absolute z-40 mt-1 w-60 overflow-hidden rounded-xl border border-line bg-panel2 p-1 text-sm shadow-xl">
              <li className="px-3 py-1 text-xs font-semibold text-muted">Who can reply?</li>
              {SCOPES.map((s) => (
                <li key={s.value}>
                  <button
                    type="button"
                    onClick={() => { setReplyScope(s.value); setShowScope(false); }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left ${s.value === replyScope ? "bg-accent/10 text-accent-bright" : "text-snow hover:bg-accent/10"}`}
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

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

      {video && (
        <div className="relative mt-2">
          <video src={video} controls className="max-h-96 w-full rounded-xl border border-line" />
          <button type="button" onClick={() => setVideo(null)} className="absolute right-2 top-2 rounded-full bg-night/80 px-2 py-0.5 text-xs text-snow">
            ✕
          </button>
        </div>
      )}

      {images.length > 0 && (
        <div className={`mt-2 grid gap-2 ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {images.map((u, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={imageAlts[i] || ""} className="h-40 w-full rounded-xl border border-line object-cover" />
              <button
                type="button"
                onClick={() => setAltEditing(altEditing === i ? null : i)}
                className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${imageAlts[i]?.trim() ? "bg-accent text-night" : "bg-night/80 text-snow"}`}
                title="Add alt text (describe the image)"
              >
                ALT
              </button>
              <button type="button" onClick={() => removeImage(i)} className="absolute right-2 top-2 rounded-full bg-night/80 px-2 py-0.5 text-xs text-snow">
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {altEditing !== null && images[altEditing] !== undefined && (
        <div className="mt-2 rounded-xl border border-accent/40 bg-panel2 p-2">
          <label className="mb-1 block text-xs font-semibold text-accent-bright">
            Alt text for image {altEditing + 1} (helps screen-reader users)
          </label>
          <textarea
            value={imageAlts[altEditing] ?? ""}
            onChange={(e) =>
              setImageAlts((prev) => prev.map((a, j) => (j === altEditing ? e.target.value.slice(0, 1000) : a)))
            }
            rows={2}
            maxLength={1000}
            placeholder="Describe this image…"
            className="w-full resize-none rounded-lg border border-line bg-panel px-3 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
          <button type="button" onClick={() => setAltEditing(null)} className="mt-1 text-xs text-accent-bright hover:underline">
            Done
          </button>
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

      {/* Thread segments */}
      {!isReply && segments.length > 0 && (
        <div className="mt-2 space-y-2 border-l-2 border-accent/30 pl-3">
          {segments.map((seg, i) => (
            <div key={i} className="relative">
              <textarea
                value={seg}
                onChange={(e) => setSegments((prev) => prev.map((s, j) => (j === i ? e.target.value : s)))}
                rows={2}
                placeholder={`Add to thread (${i + 2})…`}
                className="w-full resize-none rounded-lg border border-line bg-panel2 px-3 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSegments((prev) => prev.filter((_, j) => j !== i))}
                className="absolute right-2 top-2 text-xs text-muted hover:text-gold"
              >
                ✕
              </button>
              {seg.length > MAX && <p className="text-xs text-gold">Too long ({seg.length}/{MAX})</p>}
            </div>
          ))}
        </div>
      )}

      {/* Schedule picker */}
      {!isReply && showSchedule && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-panel2 p-2 text-sm">
          <Clock className="h-4 w-4 text-accent-bright" />
          <input
            type="datetime-local"
            value={scheduleAt}
            min={minSchedule}
            onChange={(e) => setScheduleAt(e.target.value)}
            className="rounded-lg border border-line bg-panel px-2 py-1 text-snow focus:border-accent focus:outline-none [color-scheme:dark]"
          />
          {scheduleAt && (
            <button type="button" onClick={() => { setScheduleAt(""); setShowSchedule(false); }} className="text-xs text-muted hover:text-gold">
              Clear
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-line pt-3">
        {/* Image */}
        <Tip label="Add images (up to 4)">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading || images.length >= 4 || Boolean(video)} className={toolBtn} aria-label="Add images">
            <ImageIcon className="h-[18px] w-[18px]" />
          </button>
        </Tip>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { doUpload(e.target.files?.[0]); e.target.value = ""; }} />

        {/* GIF (only when an API key is configured) */}
        {gifOn && (
          <div className="relative">
            <Tip label="Add a GIF">
              <button type="button" onClick={() => setShowGif((s) => !s)} disabled={uploading || images.length >= 4 || Boolean(video)} className={toolBtn} aria-label="Add a GIF">
                <Gif className="h-[18px] w-[18px]" />
              </button>
            </Tip>
            {showGif && <GifPicker onPick={addGif} onClose={() => setShowGif(false)} />}
          </div>
        )}

        {/* Video */}
        <Tip label="Add a video">
          <button type="button" onClick={() => videoRef.current?.click()} disabled={uploading || hasMedia} className={toolBtn} aria-label="Add a video">
            <Video className="h-[18px] w-[18px]" />
          </button>
        </Tip>
        <input ref={videoRef} type="file" accept="video/*" hidden onChange={(e) => { doUploadVideo(e.target.files?.[0]); e.target.value = ""; }} />

        {/* Poll */}
        <Tip label="Create a poll">
          <button
            type="button"
            onClick={() => setPollOptions((p) => (p ? null : ["", ""]))}
            disabled={hasMedia}
            className={`${toolBtn} ${pollOptions ? "bg-accent/10" : ""}`}
            aria-label="Create a poll"
          >
            <Poll className="h-[18px] w-[18px]" />
          </button>
        </Tip>

        {/* Emoji */}
        <div className="relative">
          <Tip label="Add an emoji">
            <button type="button" onClick={() => setShowEmoji((s) => !s)} className={toolBtn} aria-label="Add an emoji">
              <Smile className="h-[18px] w-[18px]" />
            </button>
          </Tip>
          {showEmoji && <EmojiPicker onPick={(e) => insertAtCaret(e)} onClose={() => setShowEmoji(false)} />}
        </div>

        {/* Schedule (top-level only) */}
        {!isReply && (
          <Tip label="Schedule for later">
            <button
              type="button"
              onClick={() => setShowSchedule((s) => !s)}
              className={`${toolBtn} ${scheduleAt ? "bg-accent/10" : ""}`}
              aria-label="Schedule for later"
            >
              <Clock className="h-[18px] w-[18px]" />
            </button>
          </Tip>
        )}

        {/* Add to thread (top-level only) */}
        {!isReply && (
          <Tip label="Add another post to a thread">
            <button
              type="button"
              onClick={() => setSegments((prev) => [...prev, ""])}
              disabled={segments.length >= 24}
              className={toolBtn}
              aria-label="Add another post"
            >
              <Plus className="h-[18px] w-[18px]" />
            </button>
          </Tip>
        )}

        {/* Title / article attach */}
        {attachArticle ? (
          <span className="ml-1 inline-flex max-w-[12rem] items-center gap-1.5 truncate rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs text-accent-bright">
            <FileText className="h-3.5 w-3.5 flex-none" /> <span className="truncate">{attachArticle.title}</span>
          </span>
        ) : attachTitle ? (
          <span className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs text-accent-bright">
            <Film className="h-3.5 w-3.5" /> {attachTitle.name}
          </span>
        ) : (
          <span className="ml-1"><TitleAutocomplete titles={titles} value={titleId} onChange={setTitleId} /></span>
        )}

        {episodeMode && (
          <span className="flex items-center gap-1 text-sm text-muted">
            <input value={season} onChange={(e) => setSeason(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="S" inputMode="numeric" className="w-10 rounded-lg border border-line bg-panel2 px-2 py-1.5 text-center text-snow focus:border-accent focus:outline-none" />
            <input value={episode} onChange={(e) => setEpisode(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="E" inputMode="numeric" className="w-12 rounded-lg border border-line bg-panel2 px-2 py-1.5 text-center text-snow focus:border-accent focus:outline-none" />
          </span>
        )}

        <div className="ml-auto flex items-center gap-3">
          {body.length > 0 && <CharRing count={body.length} max={MAX} />}
          <button type="button" onClick={submit} disabled={!canPost} className="btn-neon px-5 py-1.5 text-sm disabled:opacity-40">
            {pending ? "Posting…" : scheduleAt && !isReply ? "Schedule" : isReply ? "Reply" : segments.length > 0 ? "Post all" : "Post"}
          </button>
        </div>
      </div>

      {error && <p className="mt-2 text-sm text-gold">{error}</p>}
    </div>
  );
}
