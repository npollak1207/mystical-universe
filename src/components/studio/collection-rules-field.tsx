"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CONDITION_FIELD_META,
  ARTICLE_KINDS,
  ARTICLE_SOURCES,
  defaultValueForField,
  type ConditionInputKind,
} from "@/lib/collection-rules";
import type {
  CollectionRules,
  CollectionCondition,
  CollectionConditionField,
} from "@/lib/database.types";

type Option = { id: string; name: string };

const input =
  "w-full rounded-xl border border-line bg-panel2 px-3 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

const KIND_LABEL: Record<string, string> = { standard: "Standard", review: "Review", list: "List" };
const SOURCE_LABEL: Record<string, string> = { manual: "Manual", youtube: "YouTube" };

const FIELD_ORDER = Object.keys(CONDITION_FIELD_META) as CollectionConditionField[];
const MULTI_INPUTS = new Set<ConditionInputKind>([
  "categories",
  "tags",
  "titles",
  "authors",
  "kinds",
  "sources",
]);

type PreviewState = { loading: boolean; count?: number; sample?: { title: string; slug: string }[]; error?: string };

/**
 * Builds the smart-collection rule set. Membership is fully automatic, so this
 * is where a collection's contents are defined. Emits the rules as a hidden JSON
 * `rules` input consumed by saveCollection, with a live preview of what matches
 * and an optional AI starting point.
 */
export function CollectionRulesField({
  defaultRules,
  categories,
  tags,
  titles,
  authors,
}: {
  defaultRules: CollectionRules | null;
  categories: Option[];
  tags: Option[];
  titles: Option[];
  authors: Option[];
}) {
  const [match, setMatch] = useState<"all" | "any">(defaultRules?.match ?? "all");
  const [conditions, setConditions] = useState<CollectionCondition[]>(defaultRules?.conditions ?? []);
  const [preview, setPreview] = useState<PreviewState>({ loading: false });
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  function patch(i: number, next: Partial<CollectionCondition>) {
    setConditions((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...next } : c)));
  }
  function changeField(i: number, field: CollectionConditionField) {
    patch(i, { field, value: defaultValueForField(field), op: undefined });
  }
  function addCondition() {
    setConditions((prev) => [...prev, { field: "category", value: [] }]);
  }
  function removeCondition(i: number) {
    setConditions((prev) => prev.filter((_, idx) => idx !== i));
  }
  function toggleMulti(i: number, id: string) {
    const current = Array.isArray(conditions[i].value) ? (conditions[i].value as string[]) : [];
    patch(i, { value: current.includes(id) ? current.filter((x) => x !== id) : [...current, id] });
  }

  function optionsFor(field: CollectionConditionField): Option[] {
    switch (field) {
      case "category":
        return categories;
      case "tag":
        return tags;
      case "title":
        return titles;
      case "author":
        return authors;
      case "kind":
        return ARTICLE_KINDS.map((k) => ({ id: k, name: KIND_LABEL[k] ?? k }));
      case "source":
        return ARTICLE_SOURCES.map((s) => ({ id: s, name: SOURCE_LABEL[s] ?? s }));
      default:
        return [];
    }
  }

  const rules: CollectionRules = { match, conditions };
  const rulesJson = JSON.stringify(rules);

  // Live preview — debounced; shows how many published articles the RULES match
  // (overrides and the size cap are applied later, at save time).
  const hasRules = conditions.length > 0;
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      if (!hasRules) {
        if (!cancelled) setPreview({ loading: false });
        return;
      }
      if (!cancelled) setPreview((p) => ({ ...p, loading: true }));
      try {
        const res = await fetch("/api/studio/collection-preview", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: rulesJson,
        });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { count: number; sample: { title: string; slug: string }[] };
        if (!cancelled) setPreview({ loading: false, count: data.count, sample: data.sample });
      } catch {
        if (!cancelled) setPreview({ loading: false, error: "Couldn't load preview." });
      }
    }, hasRules ? 500 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [rulesJson, hasRules]);

  const sanitize = useCallback(
    (incoming: CollectionRules): CollectionCondition[] => {
      const known: Record<string, Set<string>> = {
        category: new Set(categories.map((o) => o.id)),
        tag: new Set(tags.map((o) => o.id)),
        title: new Set(titles.map((o) => o.id)),
        author: new Set(authors.map((o) => o.id)),
        kind: new Set(ARTICLE_KINDS),
        source: new Set(ARTICLE_SOURCES),
      };
      return incoming.conditions
        .filter((c) => FIELD_ORDER.includes(c.field))
        .map((c) => {
          if (MULTI_INPUTS.has(CONDITION_FIELD_META[c.field].input) && Array.isArray(c.value)) {
            const allow = known[c.field];
            const v = allow ? (c.value as string[]).filter((id) => allow.has(id)) : (c.value as string[]);
            return { ...c, value: v };
          }
          return c;
        })
        .filter((c) => !(Array.isArray(c.value) && c.value.length === 0));
    },
    [categories, tags, titles, authors],
  );

  async function suggestWithAI() {
    setAiBusy(true);
    setAiError(null);
    try {
      const nameEl = document.querySelector<HTMLInputElement>('input[name="name"]');
      const descEl = document.querySelector<HTMLTextAreaElement>('textarea[name="description"]');
      const res = await fetch("/api/ai/collection-rules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: nameEl?.value ?? "",
          description: descEl?.value ?? "",
          categories,
          tags,
          titles,
          authors,
        }),
      });
      const data = (await res.json()) as { rules?: CollectionRules; error?: string };
      if (!res.ok || !data.rules) throw new Error(data.error || "AI request failed.");
      setMatch(data.rules.match === "any" ? "any" : "all");
      setConditions(sanitize(data.rules));
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "AI request failed.");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="sm:col-span-2">
      <div className="mb-1 flex items-center justify-between">
        <span className={label}>Auto-sort rules</span>
        <button
          type="button"
          onClick={suggestWithAI}
          disabled={aiBusy}
          className="rounded-full border border-line px-3 py-1 text-xs font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60"
        >
          {aiBusy ? "Thinking…" : "✨ Suggest with AI"}
        </button>
      </div>
      <input type="hidden" name="rules" value={rulesJson} />

      <div className="space-y-3 rounded-xl border border-line bg-panel2 p-4">
        <p className="text-sm text-muted">
          Add an article automatically when it matches{" "}
          <select
            value={match}
            onChange={(e) => setMatch(e.target.value as "all" | "any")}
            className="rounded-lg border border-line bg-panel px-2 py-1 text-sm text-snow focus:border-accent focus:outline-none"
          >
            <option value="all">all</option>
            <option value="any">any</option>
          </select>{" "}
          of these rules:
        </p>
        {aiError && <p className="text-sm text-accent-bright">{aiError}</p>}

        {conditions.length === 0 && (
          <p className="text-sm text-muted/80">No rules yet — this collection will stay empty until you add one.</p>
        )}

        {conditions.map((c, i) => {
          const meta = CONDITION_FIELD_META[c.field];
          const isMulti = MULTI_INPUTS.has(meta.input);
          return (
            <div key={i} className="rounded-lg border border-line bg-panel p-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={c.field}
                  onChange={(e) => changeField(i, e.target.value as CollectionConditionField)}
                  className="flex-1 rounded-lg border border-line bg-panel2 px-2 py-1.5 text-sm text-snow focus:border-accent focus:outline-none"
                >
                  {FIELD_ORDER.map((f) => (
                    <option key={f} value={f}>
                      {CONDITION_FIELD_META[f].label}
                    </option>
                  ))}
                </select>
                {meta.op && (
                  <select
                    value={c.op ?? "any"}
                    onChange={(e) => patch(i, { op: e.target.value as "any" | "all" })}
                    className="rounded-lg border border-line bg-panel2 px-2 py-1.5 text-sm text-snow focus:border-accent focus:outline-none"
                    title="Match any or all values"
                  >
                    <option value="any">any</option>
                    <option value="all">all</option>
                  </select>
                )}
                <label className="flex items-center gap-1 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={!!c.negate}
                    onChange={(e) => patch(i, { negate: e.target.checked })}
                    className="h-3.5 w-3.5 accent-grape"
                  />
                  NOT
                </label>
                <button
                  type="button"
                  onClick={() => removeCondition(i)}
                  className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-muted hover:border-accent hover:text-accent-bright"
                  aria-label="Remove rule"
                >
                  ✕
                </button>
              </div>

              <div className="mt-2">
                {isMulti && (
                  <MultiPicker
                    options={optionsFor(c.field)}
                    selected={Array.isArray(c.value) ? (c.value as string[]) : []}
                    onToggle={(id) => toggleMulti(i, id)}
                  />
                )}
                {meta.input === "boolean" && (
                  <select
                    value={c.value ? "yes" : "no"}
                    onChange={(e) => patch(i, { value: e.target.value === "yes" })}
                    className={input}
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                )}
                {meta.input === "text" && (
                  <input
                    type="text"
                    value={typeof c.value === "string" ? c.value : ""}
                    onChange={(e) => patch(i, { value: e.target.value })}
                    placeholder="comma-separated terms, e.g. arrakis, sandworm"
                    className={input}
                  />
                )}
                {meta.input === "number" && (
                  <input
                    type="number"
                    step={c.field === "min_score" ? "0.1" : "1"}
                    min="0"
                    value={typeof c.value === "number" ? c.value : 0}
                    onChange={(e) => patch(i, { value: Number(e.target.value) })}
                    className={input}
                  />
                )}
                {meta.input === "date" && (
                  <input
                    type="date"
                    value={typeof c.value === "string" ? c.value : ""}
                    onChange={(e) => patch(i, { value: e.target.value })}
                    className={input}
                  />
                )}
              </div>
            </div>
          );
        })}

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={addCondition}
            className="text-sm font-medium text-accent-bright hover:text-accent-bright"
          >
            + Add rule
          </button>
          <PreviewBadge preview={preview} hasRules={conditions.length > 0} />
        </div>
      </div>
    </div>
  );
}

function PreviewBadge({ preview, hasRules }: { preview: PreviewState; hasRules: boolean }) {
  if (!hasRules) return null;
  if (preview.loading) return <span className="text-xs text-muted">Checking matches…</span>;
  if (preview.error) return <span className="text-xs text-muted">{preview.error}</span>;
  if (preview.count === undefined) return null;
  const sample = preview.sample ?? [];
  return (
    <span className="text-right text-xs text-muted" title={sample.map((s) => s.title).join("\n")}>
      Matches <span className="font-semibold text-accent-bright">{preview.count}</span> article
      {preview.count === 1 ? "" : "s"}
      {sample.length > 0 && (
        <>
          {": "}
          {sample.slice(0, 3).map((s) => s.title).join(", ")}
          {preview.count > 3 ? "…" : ""}
        </>
      )}
    </span>
  );
}

function MultiPicker({
  options,
  selected,
  onToggle,
}: {
  options: Option[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  if (options.length === 0) {
    return <p className="text-sm text-muted/80">Nothing to choose from yet.</p>;
  }
  return (
    <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-lg border border-line bg-panel2 p-2">
      {options.map((o) => {
        const on = selected.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onToggle(o.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              on
                ? "bg-accent text-ink"
                : "border border-line text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
            }`}
          >
            {o.name}
          </button>
        );
      })}
    </div>
  );
}
