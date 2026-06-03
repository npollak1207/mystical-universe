"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { saveArticle, autosaveArticle, type ArticleFormState } from "@/lib/actions/articles";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { markdownToHtml } from "@/components/markdown";
import { ScoreBadge } from "@/components/review";
import { TagInput } from "@/components/studio/tag-input";
import { TitleAutocomplete } from "@/components/title-autocomplete";
import { RichEditor } from "@/components/rich-editor";
import { Quote, Table, Rule, ImageIcon } from "@/components/icons";
import { slugify } from "@/lib/utils";

const TEMPLATES: Record<"review" | "list", string> = {
  review: "## The setup\n\nWhat it's about, no spoilers.\n\n## What works\n\n\n\n## What doesn't\n\n\n\n## The verdict\n\nWho should watch it.",
  list: "Intro to your ranking.\n\n## 1. First pick\n\nWhy it's here.\n\n## 2. Second pick\n\n\n\n## 3. Third pick\n",
};
import type { Article, Category, Collection, TitleEntity, ArticleKind } from "@/lib/database.types";

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

export type StaffOption = { id: string; display_name: string };

/** ISO timestamp → value for <input type="datetime-local"> (local time). */
function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function uploadToMedia(file: File): Promise<{ url?: string; error?: string }> {
  const supabase = createSupabaseBrowserClient();
  const safe = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const path = `articles/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { upsert: false });
  if (error) return { error: error.message };
  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return { url: data.publicUrl };
}

export function ArticleEditor({
  article,
  categories,
  titles = [],
  collections = [],
  assignedCollectionIds = [],
  tags = [],
  allTags = [],
  staff = [],
  isAdmin = false,
  pro = false,
  returnTo,
  template,
}: {
  article: Article | null;
  categories: Category[];
  titles?: TitleEntity[];
  collections?: Collection[];
  assignedCollectionIds?: string[];
  tags?: string[];
  allTags?: string[];
  staff?: StaffOption[];
  isAdmin?: boolean;
  // `pro` shows the staff power-tools (scheduling, SEO, featured, author,
  // collections); regular users get the clean writing-only editor.
  pro?: boolean;
  returnTo?: string;
  template?: "review" | "list";
}) {
  const router = useRouter();
  // Tracks the article id once it exists — set by autosave for new drafts so
  // an explicit save updates the same row instead of creating a duplicate.
  const [articleId, setArticleId] = useState<string | null>(article?.id ?? null);
  const action = saveArticle.bind(null, article?.id ?? null);
  const [state, formAction, pending] = useActionState<ArticleFormState, FormData>(action, undefined);

  // Controlled fields (drive the live preview + slug suggestion + checklist).
  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [dek, setDek] = useState(article?.dek ?? "");
  const [kind, setKind] = useState<ArticleKind>(article?.kind ?? (template === "review" ? "review" : template === "list" ? "list" : "standard"));
  const [body, setBody] = useState(article?.body ?? (template ? TEMPLATES[template] : ""));
  const [titleId, setTitleId] = useState(article?.title_id ?? "");
  const [hero, setHero] = useState(article?.hero_image_url ?? "");
  const [metaDescription, setMetaDescription] = useState(article?.meta_description ?? "");
  const [ogImageUrl, setOgImageUrl] = useState(article?.og_image_url ?? "");
  const [reviewScore, setReviewScore] = useState(article?.review_score?.toString() ?? "");
  const [reviewVerdict, setReviewVerdict] = useState(article?.review_verdict ?? "");
  const [pros, setPros] = useState(article?.pros?.join("\n") ?? "");
  const [cons, setCons] = useState(article?.cons?.join("\n") ?? "");
  const [whereToWatch, setWhereToWatch] = useState(article?.where_to_watch ?? "");
  const [scheduledAt, setScheduledAt] = useState(isoToLocalInput(article?.scheduled_at));

  const [tab, setTab] = useState<"rich" | "write" | "preview">("rich");
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Autosave + concurrency tracking.
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(article?.updated_at ?? null);
  const [dirty, setDirty] = useState(false);
  const [baseUpdatedAt, setBaseUpdatedAt] = useState(article?.updated_at ?? "");
  const [conflict, setConflict] = useState(false);
  const dirtyRef = useRef(false);
  const submittingRef = useRef(false);
  const conflictRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const heroFileRef = useRef<HTMLInputElement>(null);
  const inlineFileRef = useRef<HTMLInputElement>(null);

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const minutes = Math.max(1, Math.round(words / 200));

  async function runAutosave() {
    if (!formRef.current || conflictRef.current || submittingRef.current) return;
    // Don't create an empty draft — wait until there's a title or body.
    if (!articleId && !title.trim() && !body.trim()) return;
    setSaving(true);
    const fd = new FormData(formRef.current);
    const res = await autosaveArticle(articleId, undefined, fd);
    setSaving(false);
    if (res.conflict) {
      conflictRef.current = true;
      setConflict(true);
      return;
    }
    if (!res.error) {
      // First autosave of a new draft returns its id — adopt it + reflect in URL.
      if (res.id && !articleId) {
        setArticleId(res.id);
        router.replace(`/write/${res.id}`);
      }
      setSavedAt(res.savedAt ?? new Date().toISOString());
      if (res.updatedAt) setBaseUpdatedAt(res.updatedAt);
      setDirty(false);
      dirtyRef.current = false;
    }
  }

  async function runAi(task: "headline" | "dek" | "improve") {
    setAiBusy(task);
    setAiError(null);
    try {
      const ta = bodyRef.current;
      const sel = ta && ta.selectionStart !== ta.selectionEnd ? body.slice(ta.selectionStart, ta.selectionEnd) : body;
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task, title, body, text: sel }),
      });
      const data = (await res.json()) as { result?: string; error?: string };
      if (!res.ok || !data.result) {
        setAiError(data.error ?? "AI couldn't help right now.");
        return;
      }
      if (task === "headline") setTitle(data.result);
      else if (task === "dek") setDek(data.result);
      else if (ta && ta.selectionStart !== ta.selectionEnd) {
        setBody(body.slice(0, ta.selectionStart) + data.result + body.slice(ta.selectionEnd));
      } else {
        setBody(data.result);
      }
      onFormInput();
    } catch {
      setAiError("AI request failed.");
    } finally {
      setAiBusy(null);
    }
  }

  function onFormInput() {
    setDirty(true);
    dirtyRef.current = true;
    if (conflictRef.current) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(runAutosave, 2500);
  }

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current && !submittingRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  function wrap(before: string, after = before, placeholder = "") {
    const ta = bodyRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = body.slice(start, end) || placeholder;
    const next = body.slice(0, start) + before + sel + after + body.slice(end);
    setBody(next);
    onFormInput();
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, start + before.length + sel.length);
    });
  }

  function prefixLine(prefix: string) {
    const ta = bodyRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const lineStart = body.lastIndexOf("\n", start - 1) + 1;
    const next = body.slice(0, lineStart) + prefix + body.slice(lineStart);
    setBody(next);
    onFormInput();
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  }

  function insertAtCursor(text: string) {
    const ta = bodyRef.current;
    const start = ta?.selectionStart ?? body.length;
    const next = body.slice(0, start) + text + body.slice(start);
    setBody(next);
    onFormInput();
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  function onBodyKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        wrap("**", "**", "bold");
      } else if (k === "i") {
        e.preventDefault();
        wrap("*", "*", "italic");
      } else if (k === "k") {
        e.preventDefault();
        wrap("[", "](https://)", "link text");
      }
    }
  }

  async function onHeroFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHero(true);
    setUploadError(null);
    const { url, error } = await uploadToMedia(file);
    setUploadingHero(false);
    if (error) setUploadError(error);
    else if (url) {
      setHero(url);
      onFormInput();
    }
    e.target.value = "";
  }

  async function uploadAndInsert(file: File, alt: string) {
    if (!file.type.startsWith("image/")) return;
    setUploadingInline(true);
    setUploadError(null);
    const { url, error } = await uploadToMedia(file);
    setUploadingInline(false);
    if (error) setUploadError(error);
    else if (url) insertAtCursor(`\n![${alt}](${url})\n`);
  }

  async function onInlineFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      const alt = window.prompt("Describe this image (alt text, for accessibility & SEO):", base) ?? base;
      await uploadAndInsert(file, alt);
    }
    e.target.value = "";
  }

  async function onBodyDrop(e: React.DragEvent<HTMLTextAreaElement>) {
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;
    e.preventDefault();
    for (const f of files) await uploadAndInsert(f, f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  }

  async function onBodyPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = [...(e.clipboardData?.items ?? [])];
    const imageItem = items.find((it) => it.type.startsWith("image/"));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await uploadAndInsert(file, "pasted image");
  }

  const toolBtn =
    "rounded-md px-2 py-1 text-sm font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright";
  const slugPreview = slug || slugify(title) || "untitled";
  const reviewHasContent =
    reviewScore !== "" || reviewVerdict || pros.trim() || cons.trim() || whereToWatch;

  // Live SEO checklist.
  const metaForSeo = metaDescription || dek;
  const checks = [
    { ok: title.length >= 15 && title.length <= 65, text: `Title length (${title.length}/15–65)` },
    { ok: Boolean(hero), text: "Hero image set" },
    { ok: metaForSeo.length >= 50 && metaForSeo.length <= 160, text: `Meta description (${metaForSeo.length}/50–160)` },
    { ok: Boolean(slugPreview && slugPreview !== "untitled"), text: "URL slug set" },
    { ok: words >= 150, text: `Body length (${words} words)` },
  ];

  return (
    <form
      ref={formRef}
      action={formAction}
      onInput={onFormInput}
      onSubmit={() => {
        submittingRef.current = true;
      }}
      className="space-y-5"
    >
      <input type="hidden" name="baseUpdatedAt" value={baseUpdatedAt} />
      {articleId && <input type="hidden" name="currentId" value={articleId} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

      {/* Autosave / conflict status bar */}
      <div className="flex items-center justify-end gap-2 text-xs text-muted">
        {conflict ? (
          <span className="text-gold">Edited elsewhere — reload before saving. Autosave paused.</span>
        ) : saving ? (
          <span className="text-accent-bright">Saving…</span>
        ) : dirty ? (
          <span>Unsaved changes — autosaving…</span>
        ) : savedAt ? (
          <span>Draft saved {new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        ) : (
          <span>Autosaves as you write.</span>
        )}
      </div>

      {/* AI assist */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel p-2">
        <span className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">AI assist</span>
        {([
          { task: "headline", label: "Suggest headline" },
          { task: "dek", label: "Write standfirst" },
          { task: "improve", label: "Improve text" },
        ] as const).map((b) => (
          <button
            key={b.task}
            type="button"
            onClick={() => runAi(b.task)}
            disabled={aiBusy !== null}
            className="rounded-full border border-accent/40 px-3 py-1 text-xs font-medium text-accent-bright transition hover:bg-accent/10 disabled:opacity-50"
          >
            {aiBusy === b.task ? "Thinking…" : b.label}
          </button>
        ))}
        {aiError && <span className="text-xs text-gold">{aiError}</span>}
        <span className="ml-auto px-1 text-[11px] text-muted">Improve uses your selection, or the whole body</span>
      </div>

      <div>
        <label className={label} htmlFor="title">Title</label>
        <input id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} required className={input} />
        {state?.fieldErrors?.title && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.title[0]}</p>}
      </div>

      <div>
        <label className={label} htmlFor="slug">URL slug</label>
        <input id="slug" name="slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={slugify(title)} className={`${input} font-mono text-sm`} />
        <p className="mt-1 text-xs text-muted">/article/{slugPreview}</p>
      </div>

      <div>
        <label className={label} htmlFor="dek">Standfirst / subtitle</label>
        <input id="dek" name="dek" value={dek} onChange={(e) => setDek(e.target.value)} className={input} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className={label} htmlFor="kind">Type</label>
          <select id="kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as ArticleKind)} className={input}>
            <option value="standard">Article</option>
            <option value="review">Review</option>
            <option value="list">List / ranking</option>
          </select>
        </div>
        <div>
          <label className={label} htmlFor="categoryId">Category</label>
          <select id="categoryId" name="categoryId" defaultValue={article?.category_id ?? ""} className={input}>
            <option value="">— None —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <span className={label}>Movie / show</span>
          <input type="hidden" name="titleId" value={titleId} />
          <TitleAutocomplete
            titles={titles.map((t) => ({ id: t.id, name: t.name }))}
            value={titleId}
            onChange={(id) => { setTitleId(id); onFormInput(); }}
          />
        </div>
      </div>

      <div className={isAdmin ? "grid gap-4 sm:grid-cols-2" : ""}>
        <div>
          <span className={label}>Tags</span>
          <TagInput initial={tags} suggestions={allTags} onChange={onFormInput} />
        </div>
        {pro && isAdmin && (
          <div>
            <label className={label} htmlFor="authorId">Author</label>
            <select id="authorId" name="authorId" defaultValue={article?.author_id ?? ""} className={input}>
              {!article?.author_id && <option value="">— Me —</option>}
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.display_name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {kind === "review" && (
        <fieldset className="space-y-4 rounded-2xl border border-line bg-panel p-4">
          <legend className="px-2 text-sm font-semibold text-accent-bright">Review details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="reviewScore">Score (0–10)</label>
              <input id="reviewScore" name="reviewScore" type="number" min="0" max="10" step="0.1" value={reviewScore} onChange={(e) => setReviewScore(e.target.value)} className={input} />
              {state?.fieldErrors?.reviewScore && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.reviewScore[0]}</p>}
            </div>
            <div>
              <label className={label} htmlFor="whereToWatch">Where to watch</label>
              <input id="whereToWatch" name="whereToWatch" value={whereToWatch} onChange={(e) => setWhereToWatch(e.target.value)} placeholder="Netflix, Max…" className={input} />
            </div>
          </div>
          <div>
            <label className={label} htmlFor="reviewVerdict">Verdict (one or two sentences)</label>
            <textarea id="reviewVerdict" name="reviewVerdict" rows={2} value={reviewVerdict} onChange={(e) => setReviewVerdict(e.target.value)} className={input} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="pros">Pros (one per line)</label>
              <textarea id="pros" name="pros" rows={4} value={pros} onChange={(e) => setPros(e.target.value)} className={input} />
            </div>
            <div>
              <label className={label} htmlFor="cons">Cons (one per line)</label>
              <textarea id="cons" name="cons" rows={4} value={cons} onChange={(e) => setCons(e.target.value)} className={input} />
            </div>
          </div>
        </fieldset>
      )}

      {/* Hero image with upload */}
      <div>
        <label className={label} htmlFor="heroImageUrl">Hero image</label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex-1">
            <div className="flex gap-2">
              <input id="heroImageUrl" name="heroImageUrl" type="url" value={hero} onChange={(e) => setHero(e.target.value)} placeholder="https://… or upload →" className={input} />
              <button type="button" onClick={() => heroFileRef.current?.click()} disabled={uploadingHero} className="shrink-0 rounded-xl border border-line px-4 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright disabled:opacity-60">
                {uploadingHero ? "Uploading…" : "Upload"}
              </button>
              <input ref={heroFileRef} type="file" accept="image/*" hidden onChange={onHeroFile} />
            </div>
            {(() => {
              const poster = titles.find((t) => t.id === titleId)?.poster_url;
              return poster && poster !== hero ? (
                <button
                  type="button"
                  onClick={() => { setHero(poster); onFormInput(); }}
                  className="mt-2 text-xs font-medium text-accent-bright hover:underline"
                >
                  Use the attached title&rsquo;s poster as the cover
                </button>
              ) : null;
            })()}
          </div>
          {hero && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hero} alt="" className="h-20 w-32 flex-none rounded-lg border border-line object-cover" />
          )}
        </div>
      </div>

      {/* Body: toolbar + write/preview tabs */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className={label} htmlFor="body">
            Body{kind === "list" ? " — use ## for each entry (auto-numbered + TOC)" : ""}
          </label>
          <div className="flex gap-1 rounded-lg border border-line p-0.5 text-sm">
            <button type="button" onClick={() => setTab("rich")} className={`rounded-md px-3 py-1 font-medium ${tab === "rich" ? "bg-accent/10 text-accent-bright" : "text-muted"}`}>Rich</button>
            <button type="button" onClick={() => setTab("write")} className={`rounded-md px-3 py-1 font-medium ${tab === "write" ? "bg-accent/10 text-accent-bright" : "text-muted"}`}>Markdown</button>
            <button type="button" onClick={() => setTab("preview")} className={`rounded-md px-3 py-1 font-medium ${tab === "preview" ? "bg-accent/10 text-accent-bright" : "text-muted"}`}>Preview</button>
          </div>
        </div>

        {tab === "write" && (
          <div className="flex flex-wrap items-center gap-0.5 rounded-t-xl border border-b-0 border-line bg-panel px-2 py-1.5">
            <button type="button" className={toolBtn} onClick={() => wrap("**", "**", "bold")} title="Bold (⌘B)"><strong>B</strong></button>
            <button type="button" className={toolBtn} onClick={() => wrap("*", "*", "italic")} title="Italic (⌘I)"><em>I</em></button>
            <span className="mx-1 h-4 w-px bg-line" />
            <button type="button" className={toolBtn} onClick={() => prefixLine("## ")}>H2</button>
            <button type="button" className={toolBtn} onClick={() => prefixLine("### ")}>H3</button>
            <button type="button" className={toolBtn} onClick={() => prefixLine("> ")} title="Quote"><Quote className="h-4 w-4" /></button>
            <button type="button" className={toolBtn} onClick={() => prefixLine("- ")} title="List">• List</button>
            <span className="mx-1 h-4 w-px bg-line" />
            <button type="button" className={toolBtn} onClick={() => wrap("[", "](https://)", "link text")} title="Link (⌘K)">Link</button>
            <button type="button" className={toolBtn} onClick={() => wrap("`", "`", "code")} title="Inline code"><code>{`<>`}</code></button>
            <button type="button" className={toolBtn} onClick={() => insertAtCursor("\n```\ncode block\n```\n")} title="Code block">{"{ }"}</button>
            <button type="button" className={toolBtn} onClick={() => insertAtCursor("\n\n| Column | Column |\n| --- | --- |\n| Cell | Cell |\n\n")} title="Table"><Table className="h-4 w-4" /></button>
            <button type="button" className={toolBtn} onClick={() => insertAtCursor("\n\n---\n\n")} title="Divider"><Rule className="h-4 w-4" /></button>
            <button
              type="button"
              className={toolBtn}
              title="Embed video"
              onClick={() => {
                const url = window.prompt("Paste a YouTube or Vimeo URL to embed:");
                if (url?.trim()) insertAtCursor(`\n\n${url.trim()}\n\n`);
              }}
            >
              ▶ Video
            </button>
            <button type="button" className={toolBtn} onClick={() => wrap("||", "||", "spoiler")} title="Spoiler">Spoiler</button>
            <button type="button" className={`${toolBtn} inline-flex items-center gap-1`} onClick={() => inlineFileRef.current?.click()} disabled={uploadingInline} title="Insert image">
              <ImageIcon className="h-4 w-4" /> {uploadingInline ? "Uploading…" : "Image"}
            </button>
            <input ref={inlineFileRef} type="file" accept="image/*" hidden onChange={onInlineFile} />
          </div>
        )}

        {tab === "rich" ? (
          <>
            <textarea name="body" value={body} readOnly hidden />
            <RichEditor value={body} onChange={(md) => { setBody(md); onFormInput(); }} />
          </>
        ) : tab === "write" ? (
          <textarea
            id="body"
            name="body"
            ref={bodyRef}
            rows={18}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={onBodyKeyDown}
            onDrop={onBodyDrop}
            onPaste={onBodyPaste}
            className={`${input} rounded-t-none font-mono text-sm`}
          />
        ) : (
          <>
            <textarea name="body" value={body} readOnly hidden />
            <div className="rounded-xl border border-line bg-panel2 p-6">
              {hero && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={hero} alt="" className="mb-6 aspect-[16/9] w-full rounded-xl border border-line object-cover" />
              )}
              <h1 className="font-display text-3xl font-bold leading-tight text-snow">{title || "Untitled"}</h1>
              {dek && <p className="mt-2 text-lg text-muted">{dek}</p>}
              {kind === "review" && reviewHasContent && (
                <aside className="my-6 rounded-2xl border border-line border-l-[3px] border-l-accent bg-panel p-6">
                  <div className="flex items-start gap-5">
                    {reviewScore !== "" && !Number.isNaN(Number(reviewScore)) && <ScoreBadge score={Number(reviewScore)} size="lg" />}
                    <div className="min-w-0">
                      <p className="kicker">Our verdict</p>
                      {reviewVerdict && <p className="mt-1 font-display text-lg font-bold leading-snug text-snow">{reviewVerdict}</p>}
                      {whereToWatch && (
                        <p className="mt-2 text-sm text-muted"><span className="font-semibold text-snow">Where to watch:</span> {whereToWatch}</p>
                      )}
                    </div>
                  </div>
                  {(pros.trim() || cons.trim()) && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      {pros.trim() && (
                        <ul className="space-y-1 text-sm text-snow">
                          {pros.split("\n").filter((l) => l.trim()).map((l, i) => (<li key={i}>＋ {l}</li>))}
                        </ul>
                      )}
                      {cons.trim() && (
                        <ul className="space-y-1 text-sm text-muted">
                          {cons.split("\n").filter((l) => l.trim()).map((l, i) => (<li key={i}>－ {l}</li>))}
                        </ul>
                      )}
                    </div>
                  )}
                </aside>
              )}
              <div className="prose-article mt-6 max-w-none" dangerouslySetInnerHTML={{ __html: markdownToHtml(body) || "<p style='color:#6c7090'>Nothing to preview yet.</p>" }} />
            </div>
          </>
        )}

        <p className="mt-1.5 text-xs text-muted">
          {words.toLocaleString()} words · ~{minutes} min read
          {uploadError && <span className="ml-2 text-accent-bright">Upload failed: {uploadError}</span>}
        </p>
      </div>

      {/* SEO — staff power-tool */}
      {pro && (
      <div className="grid gap-4 rounded-2xl border border-line bg-panel p-4 sm:grid-cols-2">
        <div className="space-y-4">
          <div>
            <label className={label} htmlFor="metaDescription">Meta description (SEO)</label>
            <textarea id="metaDescription" name="metaDescription" rows={3} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} placeholder="Falls back to the standfirst." className={input} />
          </div>
          <div>
            <label className={label} htmlFor="ogImageUrl">Social share image URL</label>
            <input id="ogImageUrl" name="ogImageUrl" type="url" value={ogImageUrl} onChange={(e) => setOgImageUrl(e.target.value)} placeholder="Falls back to the hero / auto OG." className={input} />
          </div>
        </div>
        <div>
          <span className={label}>Publish checklist</span>
          <ul className="space-y-1.5 rounded-xl border border-line bg-panel2 p-3 text-sm">
            {checks.map((c) => (
              <li key={c.text} className={c.ok ? "text-snow" : "text-muted"}>
                <span className={c.ok ? "text-accent-bright" : "text-muted"}>{c.ok ? "✓" : "○"}</span> {c.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      )}

      {pro && collections.length > 0 && (
        <div>
          <span className={label}>Collections</span>
          <div className="flex flex-wrap gap-3 rounded-xl border border-line bg-panel p-3">
            {collections.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm text-[#cdcdd4]">
                <input type="checkbox" name="collectionIds" value={c.id} defaultChecked={assignedCollectionIds.includes(c.id)} className="h-4 w-4 accent-grape" />
                {c.name}
              </label>
            ))}
          </div>
        </div>
      )}

      {pro && (
        <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
          <input type="checkbox" name="featured" defaultChecked={article?.featured ?? false} className="h-4 w-4 accent-grape" />
          Feature on the homepage
        </label>
      )}

      {pro && (
        <div className="rounded-2xl border border-line bg-panel p-4">
          <label className={label} htmlFor="scheduledAt">Schedule publish (optional)</label>
          <input id="scheduledAt" name="scheduledAt" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={`${input} sm:w-72`} />
          <p className="mt-1 text-xs text-muted">
            Set a future time and use <span className="text-accent-bright">Schedule</span> — it goes live automatically.
            Publishing now clears the schedule.
          </p>
        </div>
      )}

      {state?.error && <p className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-gold">{state.error}</p>}

      <div className="flex flex-wrap gap-3 border-t border-line pt-5">
        <button type="submit" name="status" value="draft" disabled={pending} className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60">
          Save draft
        </button>
        {pro && (
          <button type="submit" name="status" value="draft" disabled={pending || !scheduledAt} title={scheduledAt ? "" : "Pick a date/time first"} className="rounded-full border border-accent/40 px-5 py-2.5 text-sm font-medium text-accent-bright hover:bg-accent/10 disabled:opacity-40">
            Schedule
          </button>
        )}
        <button type="submit" name="status" value="published" disabled={pending} className="btn-neon px-5 py-2.5 text-sm disabled:opacity-60">
          {pending ? "Saving…" : "Publish"}
        </button>
      </div>
    </form>
  );
}
