"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { saveArticle, autosaveArticle, type ArticleFormState } from "@/lib/actions/articles";
import { uploadImageToMedia } from "@/lib/upload";
import { TagInput } from "@/components/studio/tag-input";
import { TitleAutocomplete } from "@/components/title-autocomplete";
import { RichEditor } from "@/components/rich-editor";
import { ScoreBadge } from "@/components/review";
import { Quote, Table, Rule, ImageIcon } from "@/components/icons";
import { slugify } from "@/lib/utils";
import { parseTheme, themeStyle, themeWidthClass, themeFontClass, type ArticleTheme } from "@/lib/article-theme";
import { FONT_OPTIONS, FONT_GROUPS } from "@/lib/article-fonts";

const TEMPLATES: Record<"review" | "list", string> = {
  review: "## The setup\n\nWhat it's about, no spoilers.\n\n## What works\n\n\n\n## What doesn't\n\n\n\n## The verdict\n\nWho should watch it.",
  list: "Intro to your ranking.\n\n## 1. First pick\n\nWhy it's here.\n\n## 2. Second pick\n\n\n\n## 3. Third pick\n",
};
import type { Article, Category, Collection, TitleEntity, ArticleKind } from "@/lib/database.types";

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

export type StaffOption = { id: string; display_name: string };

/** One-click theme looks for the Theme panel. */
const THEME_PRESETS: { name: string; theme: ArticleTheme }[] = [
  { name: "Default", theme: {} },
  { name: "Editorial", theme: { headingFont: "playfair", bodyFont: "lora", width: "wide", dropcap: true } },
  { name: "Bold", theme: { headingFont: "oswald", accent: "#f87171" } },
  { name: "Classic", theme: { headingFont: "eb-garamond", bodyFont: "merriweather" } },
  { name: "Terminal", theme: { headingFont: "jetbrains-mono", bodyFont: "jetbrains-mono", accent: "#34d399" } },
];

/** A collapsible section in the settings drawer (progressive disclosure). */
function Section({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-panel">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-snow [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-muted transition group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-4 border-t border-line p-4">{children}</div>
    </details>
  );
}

/** ISO timestamp → value for <input type="datetime-local"> (local time). */
function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

  // Controlled fields (drive the slug suggestion + checklist + lints).
  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [dek, setDek] = useState(article?.dek ?? "");
  const [kind, setKind] = useState<ArticleKind>(article?.kind ?? (template === "review" ? "review" : template === "list" ? "list" : "standard"));
  const [body, setBody] = useState(article?.body ?? (template ? TEMPLATES[template] : ""));
  const [titleId, setTitleId] = useState(article?.title_id ?? "");
  const [categoryId, setCategoryId] = useState(article?.category_id ?? "");
  const [hero, setHero] = useState(article?.hero_image_url ?? "");
  const [metaDescription, setMetaDescription] = useState(article?.meta_description ?? "");
  const [ogImageUrl, setOgImageUrl] = useState(article?.og_image_url ?? "");
  const [reviewScore, setReviewScore] = useState(article?.review_score?.toString() ?? "");
  const [reviewVerdict, setReviewVerdict] = useState(article?.review_verdict ?? "");
  const [pros, setPros] = useState(article?.pros?.join("\n") ?? "");
  const [cons, setCons] = useState(article?.cons?.join("\n") ?? "");
  const [whereToWatch, setWhereToWatch] = useState(article?.where_to_watch ?? "");
  const [scheduledAt, setScheduledAt] = useState(isoToLocalInput(article?.scheduled_at));

  // "rich" = WYSIWYG (default); "write" = raw markdown for power users.
  const [tab, setTab] = useState<"rich" | "write">("rich");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState<ArticleTheme>(parseTheme(article?.theme));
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

  // Insert a footnote reference at the cursor and append its definition at the
  // end of the body — one setBody so the two edits can't clobber each other.
  function insertFootnote() {
    const ta = bodyRef.current;
    const n = (body.match(/\[\^\d+\]:/g) ?? []).length + 1;
    const ref = `[^${n}]`;
    const start = ta?.selectionStart ?? body.length;
    const next = body.slice(0, start) + ref + body.slice(start) + `\n\n[^${n}]: Your note here.`;
    setBody(next);
    onFormInput();
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + ref.length, start + ref.length);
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
    const { url, error } = await uploadImageToMedia(file);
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
    const { url, error } = await uploadImageToMedia(file);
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
  const categoryName = categories.find((c) => c.id === categoryId)?.name ?? "";
  const linkedTitleName = titles.find((t) => t.id === titleId)?.name ?? "";

  // Live SEO checklist.
  const metaForSeo = metaDescription || dek;
  const checks = [
    { ok: title.length >= 15 && title.length <= 65, text: `Title length (${title.length}/15–65)` },
    { ok: Boolean(hero), text: "Hero image set" },
    { ok: metaForSeo.length >= 50 && metaForSeo.length <= 160, text: `Meta description (${metaForSeo.length}/50–160)` },
    { ok: Boolean(slugPreview && slugPreview !== "untitled"), text: "URL slug set" },
    { ok: words >= 150, text: `Body length (${words} words)` },
  ];

  // Accessibility + readability lints, computed live from the body. Shown to
  // every author (not just staff) since they're about content quality, not SEO.
  const imagesMissingAlt = [...body.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)].filter(
    (m) => !m[1].trim(),
  ).length;
  const headingLevels = [...body.matchAll(/^(#{2,3})\s+/gm)].map((m) => m[1].length);
  const h2Count = headingLevels.filter((l) => l === 2).length;
  const h3BeforeH2 = (() => {
    let sawH2 = false;
    for (const lvl of headingLevels) {
      if (lvl === 2) sawH2 = true;
      else if (lvl === 3 && !sawH2) return true;
    }
    return false;
  })();
  const longParas = body.split("\n").filter((raw) => {
    const t = raw.trim();
    if (!t || /^(#|>|\||:::|```|!\[|https?:\/\/)/.test(t) || /^[-*]\s|^\d+\.\s/.test(t)) return false;
    return t.split(/\s+/).length > 100;
  }).length;
  const lints = [
    {
      ok: imagesMissingAlt === 0,
      text: imagesMissingAlt === 0 ? "All images have alt text" : `${imagesMissingAlt} image(s) missing alt text`,
    },
    {
      ok: !h3BeforeH2,
      text: h3BeforeH2 ? "An H3 appears before any H2 — fix heading order" : "Heading order is consistent",
    },
    {
      ok: !(words > 300 && h2Count === 0),
      text: words > 300 && h2Count === 0 ? "Long article with no subheadings — add some H2s" : "Sectioning looks good",
    },
    {
      ok: longParas === 0,
      text: longParas === 0 ? "No overly long paragraphs" : `${longParas} long paragraph(s) — consider splitting`,
    },
  ];

  const setThemeOpt = (patch: Partial<ArticleTheme>) => {
    setTheme((t) => ({ ...t, ...patch }));
    onFormInput();
  };

  const statusText = conflict
    ? "Edited elsewhere — reload before saving"
    : saving
      ? "Saving…"
      : dirty
        ? "Unsaved changes — autosaving…"
        : savedAt
          ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
          : "Autosaves as you write";

  return (
    <form
      ref={formRef}
      action={formAction}
      onInput={onFormInput}
      onSubmit={() => {
        submittingRef.current = true;
      }}
    >
      <input type="hidden" name="baseUpdatedAt" value={baseUpdatedAt} />
      <input type="hidden" name="theme" value={JSON.stringify(theme)} />
      {articleId && <input type="hidden" name="currentId" value={articleId} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

      {/* Sticky action bar — the only chrome above the live page */}
      <div className="sticky top-0 z-20 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-ink/85 px-3 py-2 backdrop-blur">
        <span className={`truncate text-xs ${conflict ? "text-gold" : "text-muted"}`}>{statusText}</span>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setSettingsOpen(true)} className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">⚙ Settings</button>
          <button type="submit" name="status" value="draft" disabled={pending} className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60">Save draft</button>
          {pro && (
            <button type="submit" name="status" value="draft" disabled={pending || !scheduledAt} title={scheduledAt ? "" : "Set a date in Settings → Publishing"} className="hidden rounded-full border border-accent/40 px-4 py-1.5 text-sm font-medium text-accent-bright hover:bg-accent/10 disabled:opacity-40 sm:inline-block">Schedule</button>
          )}
          <button type="submit" name="status" value="published" disabled={pending} className="btn-neon px-4 py-1.5 text-sm disabled:opacity-60">{pending ? "Saving…" : "Publish"}</button>
        </div>
      </div>
      {state?.error && <p className="mb-4 rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-gold">{state.error}</p>}

      {/* ─────── The whole page IS the live article ─────── */}
      <div className={`mx-auto w-full min-w-0 ${themeWidthClass(theme)} ${themeFontClass(theme)}`} style={themeStyle(theme)}>
          {/* Compact AI assist */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">✨ AI</span>
            {([
              { task: "headline", label: "Headline" },
              { task: "dek", label: "Standfirst" },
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
          </div>

          {/* Kicker — live from type + category */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className="kicker">
              {kind === "review" ? "Review" : kind === "list" ? "Ranked" : "Feature"}
              {categoryName && <> · {categoryName}</>}
            </p>
            {linkedTitleName && (
              <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent-bright">{linkedTitleName}</span>
            )}
          </div>

          {/* Title — edited in the real article h1 styling */}
          <textarea
            id="title"
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            required
            rows={1}
            placeholder="Your headline"
            className="canvas-input mt-3 w-full resize-none bg-transparent font-display text-[2rem] font-black leading-[1.04] tracking-[-0.025em] text-snow placeholder:text-muted/30 focus:outline-none sm:text-[2.7rem]"
          />
          {state?.fieldErrors?.title && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.title[0]}</p>}

          {/* Standfirst */}
          <textarea
            id="dek"
            name="dek"
            value={dek}
            onChange={(e) => setDek(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            rows={1}
            placeholder="Add a standfirst / subtitle…"
            className="canvas-input mt-4 w-full resize-none bg-transparent text-xl leading-relaxed text-[#cdcdd4] placeholder:text-muted/30 focus:outline-none"
          />

          {/* Byline (a representation of how it'll appear) */}
          <div className="mt-6 flex items-center justify-between border-b border-line pb-5">
            <div className="flex items-center gap-3">
              <span className="grid h-[42px] w-[42px] place-items-center rounded-full bg-accent-soft font-display text-sm font-bold text-accent-bright">Y</span>
              <span>
                <span className="block font-display text-sm font-bold text-snow">You</span>
                <span className="block text-xs text-muted">Draft · {minutes} min read</span>
              </span>
            </div>
          </div>

          {/* Hero / cover — click to set, exactly where it appears on the page */}
          {hero ? (
            <div className="group relative my-7 aspect-[16/9] overflow-hidden rounded-2xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero} alt="" className="h-full w-full object-cover" />
              <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/50 opacity-0 transition group-hover:opacity-100">
                <button type="button" onClick={() => heroFileRef.current?.click()} className="rounded-full bg-panel px-3 py-1.5 text-sm font-medium text-snow hover:text-accent-bright">{uploadingHero ? "Uploading…" : "Replace"}</button>
                <button type="button" onClick={() => { setHero(""); onFormInput(); }} className="rounded-full bg-panel px-3 py-1.5 text-sm font-medium text-snow hover:text-accent-bright">Remove</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => heroFileRef.current?.click()} disabled={uploadingHero} className="my-7 flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-muted transition hover:border-accent/50 hover:text-accent-bright">
              <ImageIcon className="h-7 w-7" />
              <span className="text-sm font-medium">{uploadingHero ? "Uploading…" : "Add a cover image"}</span>
            </button>
          )}
          <input ref={heroFileRef} type="file" accept="image/*" hidden onChange={onHeroFile} />
          <input type="hidden" name="heroImageUrl" value={hero} />
          {(() => {
            const poster = titles.find((t) => t.id === titleId)?.poster_url;
            return poster && poster !== hero ? (
              <button type="button" onClick={() => { setHero(poster); onFormInput(); }} className="-mt-4 mb-2 block text-xs font-medium text-accent-bright hover:underline">
                Use {linkedTitleName}&rsquo;s poster as the cover
              </button>
            ) : null;
          })()}

          {/* Live verdict box (reviews) */}
          {kind === "review" && reviewHasContent && (
            <aside className="my-6 rounded-2xl border border-line border-l-[3px] border-l-accent bg-panel p-6">
              <div className="flex items-start gap-5">
                {reviewScore !== "" && !Number.isNaN(Number(reviewScore)) && <ScoreBadge score={Number(reviewScore)} size="lg" />}
                <div className="min-w-0">
                  <p className="kicker">Our verdict</p>
                  {reviewVerdict && <p className="mt-1 font-display text-lg font-bold leading-snug text-snow">{reviewVerdict}</p>}
                  {whereToWatch && <p className="mt-2 text-sm text-muted"><span className="font-semibold text-snow">Where to watch:</span> {whereToWatch}</p>}
                </div>
              </div>
              {(pros.trim() || cons.trim()) && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {pros.trim() && <ul className="space-y-1 text-sm text-snow">{pros.split("\n").filter((l) => l.trim()).map((l, i) => (<li key={i}>＋ {l}</li>))}</ul>}
                  {cons.trim() && <ul className="space-y-1 text-sm text-muted">{cons.split("\n").filter((l) => l.trim()).map((l, i) => (<li key={i}>－ {l}</li>))}</ul>}
                </div>
              )}
            </aside>
          )}

          {kind === "list" && (
            <p className="mb-2 text-xs text-muted">Tip: use <span className="font-mono">##</span> for each ranked entry (auto-numbered + TOC).</p>
          )}

          {/* Body */}
          <div className="mt-5">
            <div className="mb-1 flex items-center justify-end">
              {tab === "rich" ? (
                <button type="button" onClick={() => setTab("write")} className="text-xs font-medium text-muted hover:text-accent-bright">
                  Edit as Markdown
                </button>
              ) : (
                <button type="button" onClick={() => setTab("rich")} className="text-xs font-medium text-accent-bright hover:underline">
                  ← Back to editor
                </button>
              )}
            </div>

            {tab === "rich" ? (
              <>
                <textarea name="body" value={body} readOnly hidden />
                <RichEditor value={body} onChange={(md) => { setBody(md); onFormInput(); }} />
              </>
            ) : (
              <>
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
                  <button type="button" className={toolBtn} onClick={() => insertAtCursor("\n\n:::note\nSomething worth highlighting.\n:::\n\n")} title="Callout (note / tip / warning / danger)">Callout</button>
                  <button type="button" className={toolBtn} title="Footnote" onClick={insertFootnote}>Footnote</button>
                  <button type="button" className={`${toolBtn} inline-flex items-center gap-1`} onClick={() => inlineFileRef.current?.click()} disabled={uploadingInline} title="Insert image">
                    <ImageIcon className="h-4 w-4" /> {uploadingInline ? "Uploading…" : "Image"}
                  </button>
                  <input ref={inlineFileRef} type="file" accept="image/*" hidden onChange={onInlineFile} />
                </div>
                <textarea
                  id="body"
                  name="body"
                  ref={bodyRef}
                  rows={20}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={onBodyKeyDown}
                  onDrop={onBodyDrop}
                  onPaste={onBodyPaste}
                  className={`${input} rounded-t-none font-mono text-sm`}
                />
              </>
            )}

            <p className="mt-1.5 text-xs text-muted">
              {words.toLocaleString()} words · ~{minutes} min read
              {uploadError && <span className="ml-2 text-accent-bright">Upload failed: {uploadError}</span>}
            </p>

            {/* Accessibility + readability hints (all authors). */}
            <div className="mt-3 rounded-xl border border-line bg-panel p-3">
              <p className="kicker mb-2">Quality &amp; accessibility</p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {lints.map((l) => (
                  <li key={l.text} className={`text-sm ${l.ok ? "text-muted" : "text-gold"}`}>
                    <span className={l.ok ? "text-accent-bright" : "text-gold"}>{l.ok ? "✓" : "!"}</span> {l.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* ─────── Settings slide-over (the only non-canvas chrome) ─────── */}
        {settingsOpen && (
          <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setSettingsOpen(false)} aria-hidden />
        )}
        <aside
          className={`fixed inset-y-0 right-0 z-50 flex w-[380px] max-w-[88vw] flex-col overflow-y-auto border-l border-line bg-ink p-4 shadow-2xl transition-transform ${settingsOpen ? "translate-x-0" : "translate-x-full"}`}
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display font-semibold text-snow">Article settings</h2>
            <button type="button" onClick={() => setSettingsOpen(false)} className="rounded-md px-2 py-1 text-muted hover:bg-accent/10 hover:text-accent-bright" aria-label="Close settings">✕</button>
          </div>
          <div className="space-y-4">

          {/* Details */}
          <Section title="Details" defaultOpen>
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
              <select id="categoryId" name="categoryId" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); onFormInput(); }} className={input}>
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
          </Section>

          {/* Review details */}
          {kind === "review" && (
            <Section title="Review details" defaultOpen>
              <div>
                <label className={label} htmlFor="reviewScore">Score (0–10)</label>
                <input id="reviewScore" name="reviewScore" type="number" min="0" max="10" step="0.1" value={reviewScore} onChange={(e) => setReviewScore(e.target.value)} className={input} />
                {state?.fieldErrors?.reviewScore && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.reviewScore[0]}</p>}
              </div>
              <div>
                <label className={label} htmlFor="whereToWatch">Where to watch</label>
                <input id="whereToWatch" name="whereToWatch" value={whereToWatch} onChange={(e) => setWhereToWatch(e.target.value)} placeholder="Netflix, Max…" className={input} />
              </div>
              <div>
                <label className={label} htmlFor="reviewVerdict">Verdict</label>
                <textarea id="reviewVerdict" name="reviewVerdict" rows={2} value={reviewVerdict} onChange={(e) => setReviewVerdict(e.target.value)} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="pros">Pros (one per line)</label>
                <textarea id="pros" name="pros" rows={3} value={pros} onChange={(e) => setPros(e.target.value)} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="cons">Cons (one per line)</label>
                <textarea id="cons" name="cons" rows={3} value={cons} onChange={(e) => setCons(e.target.value)} className={input} />
              </div>
            </Section>
          )}

          {/* SEO & sharing — staff power-tool */}
          {pro && (
            <Section title="SEO & sharing">
              <div>
                <label className={label} htmlFor="metaDescription">Meta description</label>
                <textarea id="metaDescription" name="metaDescription" rows={3} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} placeholder="Falls back to the standfirst." className={input} />
              </div>
              <div>
                <label className={label} htmlFor="ogImageUrl">Social share image URL</label>
                <input id="ogImageUrl" name="ogImageUrl" type="url" value={ogImageUrl} onChange={(e) => setOgImageUrl(e.target.value)} placeholder="Falls back to the hero / auto OG." className={input} />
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
            </Section>
          )}

          {/* Publishing — staff power-tool */}
          {pro && (
            <Section title="Publishing">
              <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
                <input type="checkbox" name="featured" defaultChecked={article?.featured ?? false} className="h-4 w-4 accent-grape" />
                Feature on the homepage
              </label>
              {collections.length > 0 && (
                <div>
                  <span className={label}>Collections</span>
                  <div className="flex flex-wrap gap-3 rounded-xl border border-line bg-panel2 p-3">
                    {collections.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-sm text-[#cdcdd4]">
                        <input type="checkbox" name="collectionIds" value={c.id} defaultChecked={assignedCollectionIds.includes(c.id)} className="h-4 w-4 accent-grape" />
                        {c.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className={label} htmlFor="scheduledAt">Schedule publish</label>
                <input id="scheduledAt" name="scheduledAt" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={input} />
                <p className="mt-1 text-xs text-muted">Set a time, then use <span className="text-accent-bright">Schedule</span>. Publishing now clears it.</p>
              </div>
            </Section>
          )}

          {/* Theme */}
          <Section title="Theme">
            {/* Presets — one click sets a coordinated look. */}
            <div>
              <span className={label}>Presets</span>
              <div className="flex flex-wrap gap-2">
                {THEME_PRESETS.map((p) => (
                  <button key={p.name} type="button" onClick={() => { setTheme(p.theme); onFormInput(); }} className="rounded-full border border-line px-3 py-1 text-xs font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright">
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={label}>Accent color</span>
              <div className="flex flex-wrap items-center gap-2">
                {["#a78bfa", "#f87171", "#34d399", "#fbbf24", "#60a5fa", "#fb7185"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setThemeOpt({ accent: c })}
                    className={`h-6 w-6 rounded-full border ${theme.accent === c ? "border-snow" : "border-line"}`}
                    style={{ background: c }}
                    title={c}
                  />
                ))}
                <input type="color" value={theme.accent ?? "#a78bfa"} onChange={(e) => setThemeOpt({ accent: e.target.value })} className="h-6 w-6 cursor-pointer rounded-full border border-line bg-transparent p-0" title="Custom accent" />
                <button type="button" onClick={() => setThemeOpt({ accent: undefined })} className="text-xs text-muted hover:text-accent-bright">Default</button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className={label}>Heading font
                <select value={theme.headingFont ?? ""} onChange={(e) => setThemeOpt({ headingFont: e.target.value || undefined })} className={input}>
                  <option value="">Default (Archivo)</option>
                  {FONT_GROUPS.map((g) => (
                    <optgroup key={g} label={g}>
                      {FONT_OPTIONS.filter((f) => f.group === g).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className={label}>Body font
                <select value={theme.bodyFont ?? ""} onChange={(e) => setThemeOpt({ bodyFont: e.target.value || undefined })} className={input}>
                  <option value="">Default (Inter)</option>
                  {FONT_GROUPS.map((g) => (
                    <optgroup key={g} label={g}>
                      {FONT_OPTIONS.filter((f) => f.group === g).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className={label}>Width
                <select value={theme.width ?? "standard"} onChange={(e) => setThemeOpt({ width: e.target.value === "wide" ? "wide" : undefined })} className={input}>
                  <option value="standard">Standard</option>
                  <option value="wide">Wide</option>
                </select>
              </label>
              <label className={label}>Hero
                <select value={theme.hero ?? "standard"} onChange={(e) => setThemeOpt({ hero: e.target.value === "standard" ? undefined : (e.target.value as ArticleTheme["hero"]) })} className={input}>
                  <option value="standard">Standard</option>
                  <option value="full">Full-bleed</option>
                  <option value="gradient">Gradient</option>
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
              <input type="checkbox" checked={Boolean(theme.dropcap)} onChange={(e) => setThemeOpt({ dropcap: e.target.checked || undefined })} className="h-4 w-4 accent-grape" />
              Drop cap on the opening paragraph
            </label>

            {/* Live font preview — h2 picks up the heading font, the prose p the body font */}
            <div className={`rounded-xl border border-line bg-panel2 p-3 ${themeFontClass(theme)}`} style={themeStyle(theme)}>
              <h2 className="m-0 text-xl font-bold text-snow">Aa — Headline preview</h2>
              <div className="prose-article mt-1">
                <p className="m-0 text-sm text-muted">The quick brown fox jumps over the lazy dog.</p>
              </div>
            </div>
          </Section>

          {/* Advanced */}
          <Section title="Advanced">
            <div>
              <label className={label} htmlFor="slug">URL slug</label>
              <input id="slug" name="slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={slugify(title)} className={`${input} font-mono text-sm`} />
              <p className="mt-1 text-xs text-muted">/article/{slugPreview}</p>
            </div>
            <div>
              <label className={label} htmlFor="heroUrlField">Cover image URL</label>
              <input id="heroUrlField" type="url" value={hero} onChange={(e) => { setHero(e.target.value); onFormInput(); }} placeholder="https://…" className={input} />
              <p className="mt-1 text-xs text-muted">Or set it visually on the canvas.</p>
            </div>
          </Section>
          </div>
        </aside>
    </form>
  );
}
