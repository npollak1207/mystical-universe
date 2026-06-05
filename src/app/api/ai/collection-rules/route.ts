import { requireRole } from "@/lib/dal";
import { suggestCollectionRules, type NamedOption } from "@/lib/collection-ai";

// Staff-only; runs at request time. Proposes a smart-rule set from a
// collection's name/description + the available taxonomy, validated against the
// UI's schema. AI is a starting point, not the source of truth.
export async function POST(req: Request) {
  await requireRole("author");

  let payload: {
    name?: string;
    description?: string;
    categories?: NamedOption[];
    tags?: NamedOption[];
    titles?: NamedOption[];
    authors?: NamedOption[];
  };
  try {
    payload = await req.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  try {
    const rules = await suggestCollectionRules({
      name: payload.name ?? "",
      description: payload.description ?? "",
      categories: payload.categories ?? [],
      tags: payload.tags ?? [],
      titles: payload.titles ?? [],
      authors: payload.authors ?? [],
    });
    return Response.json({ rules });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Couldn't generate rules.";
    const status = msg.includes("configured") ? 503 : 502;
    return Response.json({ error: msg }, { status });
  }
}
