// Server-only: ask Claude to propose a smart-rule set from a collection's
// name/description + the available taxonomy. Shared by the web and mobile
// endpoints. The result is validated against the same schema the UI uses.

import "server-only";
import { CollectionRulesSchema } from "@/lib/collection-rules";
import type { CollectionRules } from "@/lib/database.types";

export type NamedOption = { id: string; name: string };

export interface SuggestInput {
  name: string;
  description: string;
  categories: NamedOption[];
  tags: NamedOption[];
  titles: NamedOption[];
  authors: NamedOption[];
}

const SYSTEM =
  "You generate smart-collection rules for a movies & TV publication's CMS. " +
  "You ONLY output a single JSON object, no prose, no markdown fences.";

function buildPrompt(input: SuggestInput): string {
  const list = (xs: NamedOption[]) =>
    xs.length ? xs.map((x) => `${x.name} = ${x.id}`).join("; ") : "(none)";
  return `Collection name: "${input.name}"
Description: "${input.description}"

Produce a JSON object: { "match": "all" | "any", "conditions": Condition[] }.
Each Condition: { "field": <field>, "value": <value>, "negate"?: boolean, "op"?: "any"|"all" }.

Fields and value types:
- category: value = array of category IDs
- tag: value = array of tag IDs (op "any"/"all")
- title: value = array of title/franchise IDs
- author: value = array of author IDs
- kind: value = array of ["standard","review","list"]
- source: value = array of ["manual","youtube"]
- featured: value = boolean
- has_hero: value = boolean
- keyword: value = comma-separated string of terms (op "any"/"all")
- min_score: value = number 0-10
- min_views: value = number
- published_after / published_before: value = "YYYY-MM-DD"
- published_within_days: value = number

Use ONLY these IDs (do not invent IDs):
Categories: ${list(input.categories)}
Tags: ${list(input.tags)}
Titles: ${list(input.titles)}
Authors: ${list(input.authors)}

Prefer matching by category/tag/title IDs when they fit the collection's theme; fall back to keyword only when no taxonomy fits. Keep it to 1-3 focused conditions. Output the JSON object only.`;
}

function extractJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("no json");
  return JSON.parse(cleaned.slice(start, end + 1));
}

/** Returns validated rules, or throws Error with a user-safe message. */
export async function suggestCollectionRules(input: SuggestInput): Promise<CollectionRules> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("AI isn't configured (set ANTHROPIC_API_KEY).");
  if (!input.name?.trim() && !input.description?.trim()) {
    throw new Error("Add a name or description first.");
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 800,
      system: SYSTEM,
      messages: [{ role: "user", content: buildPrompt(input) }],
    }),
  });
  if (!res.ok) throw new Error(`AI request failed (${res.status}).`);

  const data = (await res.json()) as { content?: { text?: string }[] };
  const raw = (data.content?.[0]?.text ?? "").trim();
  return CollectionRulesSchema.parse(extractJson(raw));
}
