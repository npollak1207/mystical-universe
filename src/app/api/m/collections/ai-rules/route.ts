import { bearerUser, isStaffRole, unauthorized } from "@/lib/api-auth";
import { suggestCollectionRules, type NamedOption } from "@/lib/collection-ai";

// Native-app AI rule suggestions (mirrors /api/ai/collection-rules).
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  let body: {
    name?: string;
    description?: string;
    categories?: NamedOption[];
    tags?: NamedOption[];
    titles?: NamedOption[];
    authors?: NamedOption[];
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }

  try {
    const rules = await suggestCollectionRules({
      name: body.name ?? "",
      description: body.description ?? "",
      categories: body.categories ?? [],
      tags: body.tags ?? [],
      titles: body.titles ?? [],
      authors: body.authors ?? [],
    });
    return Response.json({ rules });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Couldn't generate rules.";
    return Response.json({ error: msg }, { status: msg.includes("configured") ? 503 : 502 });
  }
}
