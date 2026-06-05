// Pure, isomorphic rule layer for smart collections — no DB, no server-only
// imports, so the same code runs in the rule-builder UI (client), the live
// preview, the save actions, and the cron sort job. Types live in
// database.types.ts to avoid an import cycle; this file owns the evaluator, the
// UI metadata, and the parser.

import { z } from "zod";
import type {
  ArticleKind,
  ArticleSource,
  CollectionCondition,
  CollectionConditionField,
  CollectionRules,
} from "@/lib/database.types";

/** The minimal article shape the evaluator needs (a structural subset). */
export interface EvaluableArticle {
  kind: ArticleKind;
  source: ArticleSource;
  category_id: string | null;
  title_id: string | null;
  author_id: string;
  featured: boolean;
  hero_image_url: string | null;
  review_score: number | null;
  view_count: number;
  published_at: string | null;
  title: string;
  dek: string | null;
  body: string;
}

const CONDITION_FIELDS = [
  "category",
  "tag",
  "title",
  "kind",
  "author",
  "source",
  "featured",
  "has_hero",
  "keyword",
  "min_score",
  "min_views",
  "published_after",
  "published_before",
  "published_within_days",
] as const;

/** Input control each field needs in the rule-builder UI. */
export type ConditionInputKind =
  | "categories"
  | "tags"
  | "titles"
  | "authors"
  | "kinds"
  | "sources"
  | "boolean"
  | "text"
  | "number"
  | "date";

export const CONDITION_FIELD_META: Record<
  CollectionConditionField,
  { label: string; input: ConditionInputKind; op?: boolean }
> = {
  category: { label: "Category is one of", input: "categories" },
  tag: { label: "Tags", input: "tags", op: true },
  title: { label: "Franchise / title is one of", input: "titles" },
  kind: { label: "Article type is", input: "kinds" },
  author: { label: "Author is one of", input: "authors" },
  source: { label: "Source is", input: "sources" },
  featured: { label: "Featured", input: "boolean" },
  has_hero: { label: "Has a cover image", input: "boolean" },
  keyword: { label: "Title/body contains", input: "text", op: true },
  min_score: { label: "Review score is at least", input: "number" },
  min_views: { label: "View count is at least", input: "number" },
  published_after: { label: "Published on or after", input: "date" },
  published_before: { label: "Published on or before", input: "date" },
  published_within_days: { label: "Published in the last N days", input: "number" },
};

export const ARTICLE_KINDS: ArticleKind[] = ["standard", "review", "list"];
export const ARTICLE_SOURCES: ArticleSource[] = ["manual", "youtube"];

/** Default value for a freshly-added condition of the given field. */
export function defaultValueForField(
  field: CollectionConditionField,
): CollectionCondition["value"] {
  switch (CONDITION_FIELD_META[field].input) {
    case "categories":
    case "tags":
    case "titles":
    case "authors":
    case "kinds":
    case "sources":
      return [];
    case "boolean":
      return true;
    case "number":
      return field === "published_within_days" ? 30 : 0;
    case "text":
    case "date":
      return "";
  }
}

// ----- Zod schema (validate rules coming from the form / stored JSON) -------

export const CollectionRulesSchema = z.object({
  match: z.enum(["all", "any"]).default("all"),
  conditions: z
    .array(
      z.object({
        field: z.enum(CONDITION_FIELDS),
        value: z.union([z.array(z.string()), z.string(), z.number(), z.boolean()]),
        negate: z.boolean().optional(),
        op: z.enum(["any", "all"]).optional(),
      }),
    )
    .default([]),
});

/**
 * Parse the hidden `rules` form field (a JSON string). Returns null for
 * missing/empty/invalid input or a rule set with no conditions — null means
 * "no members", the correct fully-automatic default.
 */
export function parseRulesField(raw: unknown): CollectionRules | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = CollectionRulesSchema.parse(JSON.parse(raw));
    return parsed.conditions.length ? parsed : null;
  } catch {
    return null;
  }
}

// ----- Evaluator -----------------------------------------------------------

const asStringArray = (v: CollectionCondition["value"]): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const DAY_MS = 86_400_000;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word match for ASCII terms (avoids "art" matching "Bart"); substring otherwise. */
function termInHaystack(hay: string, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return false;
  if (/^[a-z0-9 ]+$/.test(t)) return new RegExp(`\\b${escapeRegExp(t)}\\b`, "i").test(hay);
  return hay.includes(t);
}

function rawConditionMatches(
  c: CollectionCondition,
  article: EvaluableArticle,
  tagIds: Set<string>,
  now: number,
): boolean {
  switch (c.field) {
    case "category":
      return article.category_id != null && asStringArray(c.value).includes(article.category_id);
    case "title":
      return article.title_id != null && asStringArray(c.value).includes(article.title_id);
    case "author":
      return asStringArray(c.value).includes(article.author_id);
    case "tag": {
      const ids = asStringArray(c.value);
      if (!ids.length) return false;
      return c.op === "all" ? ids.every((id) => tagIds.has(id)) : ids.some((id) => tagIds.has(id));
    }
    case "kind":
      return asStringArray(c.value).includes(article.kind);
    case "source":
      return asStringArray(c.value).includes(article.source);
    case "featured":
      return Boolean(c.value) === article.featured;
    case "has_hero":
      return Boolean(c.value) === (article.hero_image_url != null && article.hero_image_url !== "");
    case "keyword": {
      const terms = String(c.value ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      if (!terms.length) return false;
      const hay = `${article.title} ${article.dek ?? ""} ${article.body}`.toLowerCase();
      return c.op === "all"
        ? terms.every((t) => termInHaystack(hay, t))
        : terms.some((t) => termInHaystack(hay, t));
    }
    case "min_score": {
      const min = typeof c.value === "number" ? c.value : Number(c.value);
      return article.review_score != null && !Number.isNaN(min) && article.review_score >= min;
    }
    case "min_views": {
      const min = typeof c.value === "number" ? c.value : Number(c.value);
      return !Number.isNaN(min) && article.view_count >= min;
    }
    case "published_after": {
      if (!article.published_at || typeof c.value !== "string" || !c.value) return false;
      return new Date(article.published_at).getTime() >= new Date(c.value).getTime();
    }
    case "published_before": {
      if (!article.published_at || typeof c.value !== "string" || !c.value) return false;
      return new Date(article.published_at).getTime() <= new Date(c.value).getTime();
    }
    case "published_within_days": {
      const days = typeof c.value === "number" ? c.value : Number(c.value);
      if (!article.published_at || Number.isNaN(days) || days <= 0) return false;
      return new Date(article.published_at).getTime() >= now - days * DAY_MS;
    }
    default:
      return false;
  }
}

function conditionMatches(
  c: CollectionCondition,
  article: EvaluableArticle,
  tagIds: Set<string>,
  now: number,
): boolean {
  const matched = rawConditionMatches(c, article, tagIds, now);
  return c.negate ? !matched : matched;
}

/** Does any collection rule reference a relative-time field? (cron can't skip these). */
export function rulesUseRelativeTime(rules: CollectionRules | null | undefined): boolean {
  return !!rules?.conditions.some((c) => c.field === "published_within_days");
}

/**
 * True if `article` belongs in a collection with the given rules. An empty /
 * null rule set never matches (a collection only collects what it's told to).
 */
export function articleMatchesRules(
  article: EvaluableArticle,
  tagIds: Set<string>,
  rules: CollectionRules | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!rules || !rules.conditions.length) return false;
  const test = (c: CollectionCondition) => conditionMatches(c, article, tagIds, now);
  return rules.match === "any" ? rules.conditions.some(test) : rules.conditions.every(test);
}
