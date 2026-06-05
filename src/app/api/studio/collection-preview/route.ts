import { requireRole } from "@/lib/dal";
import { parseRulesField } from "@/lib/collection-rules";
import { previewRules } from "@/lib/collection-preview";

// Staff-only; runs at request time. Returns how many PUBLISHED articles the
// given rules currently match, plus a small sample (rules only — overrides and
// the size cap apply at save time).
export async function POST(req: Request) {
  await requireRole("author");
  const rules = parseRulesField(await req.text());
  return Response.json(await previewRules(rules));
}
