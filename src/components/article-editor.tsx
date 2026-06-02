"use client";

import { useActionState, useRef, useState } from "react";
import { saveArticle, type ArticleFormState } from "@/lib/actions/articles";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { markdownToHtml } from "@/components/markdown";
import type { Article, Category, Collection, TitleEntity, ArticleKind } from "@/lib/database.types";

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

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
}: {
  article: Article | null;
  categories: Category[];
  titles?: TitleEntity[];
  collections?: Collection[];
  assignedCollectionIds?: string[];
}) {
  const action = saveArticle.bind(null, article?.id ?? null);
  const [state, formAction, pending] = useActionState<ArticleFormState, FormData>(action, undefined);

  const [kind, setKind] = useState<ArticleKind>(article?.kind ?? "standard");
  const [body, setBody] = useState(article?.body ?? "");
  const [hero, setHero] = useState(article?.hero_image_url ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const heroFileRef = useRef<HTMLInputElement>(null);
  const inlineFileRef = useRef<HTMLInputElement>(null);

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const minutes = Math.max(1, Math.round(words / 200));

  function wrap(before: string, after = before, placeholder = "") {
    const ta = bodyRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = body.slice(start, end) || placeholder;
    const next = body.slice(0, start) + before + sel + after + body.slice(end);
    setBody(next);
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
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  async function onHeroFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHero(true);
    setUploadError(null);
    const { url, error } = await uploadToMedia(file);
    setUploadingHero(false);
    if (error) setUploadError(error);
    else if (url) setHero(url);
    e.target.value = "";
  }

  async function onInlineFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingInline(true);
    setUploadError(null);
    const { url, error } = await uploadToMedia(file);
    setUploadingInline(false);
    if (error) setUploadError(error);
    else if (url) insertAtCursor(`\n![${file.name}](${url})\n`);
    e.target.value = "";
  }

  const toolBtn =
    "rounded-md px-2 py-1 text-sm font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright";

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label className={label} htmlFor="title">Title</label>
        <input id="title" name="title" defaultValue={article?.title ?? ""} required className={input} />
        {state?.fieldErrors?.title && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.title[0]}</p>}
      </div>

      <div>
        <label className={label} htmlFor="dek">Standfirst / subtitle</label>
        <input id="dek" name="dek" defaultValue={article?.dek ?? ""} className={input} />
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
          <label className={label} htmlFor="titleId">Movie / show</label>
          <select id="titleId" name="titleId" defaultValue={article?.title_id ?? ""} className={input}>
            <option value="">— None —</option>
            {titles.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      </div>

      {kind === "review" && (
        <fieldset className="space-y-4 rounded-2xl border border-line bg-panel p-4">
          <legend className="px-2 text-sm font-semibold text-accent-bright">Review details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="reviewScore">Score (0–10)</label>
              <input id="reviewScore" name="reviewScore" type="number" min="0" max="10" step="0.1" defaultValue={article?.review_score ?? ""} className={input} />
              {state?.fieldErrors?.reviewScore && <p className="mt-1 text-xs text-accent-bright">{state.fieldErrors.reviewScore[0]}</p>}
            </div>
            <div>
              <label className={label} htmlFor="whereToWatch">Where to watch</label>
              <input id="whereToWatch" name="whereToWatch" defaultValue={article?.where_to_watch ?? ""} placeholder="Netflix, Max…" className={input} />
            </div>
          </div>
          <div>
            <label className={label} htmlFor="reviewVerdict">Verdict (one or two sentences)</label>
            <textarea id="reviewVerdict" name="reviewVerdict" rows={2} defaultValue={article?.review_verdict ?? ""} className={input} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="pros">Pros (one per line)</label>
              <textarea id="pros" name="pros" rows={4} defaultValue={article?.pros?.join("\n") ?? ""} className={input} />
            </div>
            <div>
              <label className={label} htmlFor="cons">Cons (one per line)</label>
              <textarea id="cons" name="cons" rows={4} defaultValue={article?.cons?.join("\n") ?? ""} className={input} />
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
              <input
                id="heroImageUrl"
                name="heroImageUrl"
                type="url"
                value={hero}
                onChange={(e) => setHero(e.target.value)}
                placeholder="https://… or upload →"
                className={input}
              />
              <button
                type="button"
                onClick={() => heroFileRef.current?.click()}
                disabled={uploadingHero}
                className="shrink-0 rounded-xl border border-line px-4 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright disabled:opacity-60"
              >
                {uploadingHero ? "Uploading…" : "Upload"}
              </button>
              <input ref={heroFileRef} type="file" accept="image/*" hidden onChange={onHeroFile} />
            </div>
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
            <button type="button" onClick={() => setTab("write")} className={`rounded-md px-3 py-1 font-medium ${tab === "write" ? "bg-accent/10 text-accent-bright" : "text-muted"}`}>Write</button>
            <button type="button" onClick={() => setTab("preview")} className={`rounded-md px-3 py-1 font-medium ${tab === "preview" ? "bg-accent/10 text-accent-bright" : "text-muted"}`}>Preview</button>
          </div>
        </div>

        {tab === "write" && (
          <div className="flex flex-wrap items-center gap-0.5 rounded-t-xl border border-b-0 border-line bg-panel px-2 py-1.5">
            <button type="button" className={toolBtn} onClick={() => wrap("**", "**", "bold")}><strong>B</strong></button>
            <button type="button" className={toolBtn} onClick={() => wrap("*", "*", "italic")}><em>I</em></button>
            <span className="mx-1 h-4 w-px bg-line" />
            <button type="button" className={toolBtn} onClick={() => prefixLine("## ")}>H2</button>
            <button type="button" className={toolBtn} onClick={() => prefixLine("### ")}>H3</button>
            <button type="button" className={toolBtn} onClick={() => prefixLine("> ")}>❝</button>
            <button type="button" className={toolBtn} onClick={() => prefixLine("- ")}>• List</button>
            <span className="mx-1 h-4 w-px bg-line" />
            <button type="button" className={toolBtn} onClick={() => wrap("[", "](https://)", "link text")}>Link</button>
            <button type="button" className={toolBtn} onClick={() => wrap("||", "||", "spoiler")}>Spoiler</button>
            <button type="button" className={toolBtn} onClick={() => inlineFileRef.current?.click()} disabled={uploadingInline}>
              {uploadingInline ? "Uploading…" : "🖼 Image"}
            </button>
            <input ref={inlineFileRef} type="file" accept="image/*" hidden onChange={onInlineFile} />
          </div>
        )}

        {tab === "write" ? (
          <textarea
            id="body"
            name="body"
            ref={bodyRef}
            rows={18}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={`${input} rounded-t-none font-mono text-sm`}
          />
        ) : (
          <>
            <textarea name="body" value={body} readOnly hidden />
            <div
              className="prose-article min-h-[18rem] max-w-none rounded-xl border border-line bg-panel2 p-4"
              dangerouslySetInnerHTML={{ __html: markdownToHtml(body) || "<p style='color:#6c7090'>Nothing to preview yet.</p>" }}
            />
          </>
        )}

        <p className="mt-1.5 text-xs text-muted">
          {words.toLocaleString()} words · ~{minutes} min read
          {uploadError && <span className="ml-2 text-accent-bright">Upload failed: {uploadError}</span>}
        </p>
      </div>

      {collections.length > 0 && (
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

      <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
        <input type="checkbox" name="featured" defaultChecked={article?.featured ?? false} className="h-4 w-4 accent-grape" />
        Feature on the homepage
      </label>

      {state?.error && <p className="text-sm text-accent-bright">{state.error}</p>}

      <div className="flex gap-3 border-t border-line pt-5">
        <button type="submit" name="status" value="draft" disabled={pending} className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60">
          Save draft
        </button>
        <button type="submit" name="status" value="published" disabled={pending} className="btn-neon px-5 py-2.5 text-sm disabled:opacity-60">
          {pending ? "Saving…" : "Publish"}
        </button>
      </div>
    </form>
  );
}
