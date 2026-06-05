import { revalidateTag } from "next/cache";
import { bearerUser, isStaffRole, unauthorized } from "@/lib/api-auth";
import { TAGS } from "@/lib/queries";
import { applyOverride, pinBySlug } from "@/lib/collection-admin";

// Native-app pin/exclude overrides. mode: "include" | "exclude" | "clear", or
// pass `slug` to pin an article by slug.
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  let body: { collectionId?: string; articleId?: string; slug?: string; mode?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.collectionId) return Response.json({ error: "collectionId required." }, { status: 400 });

  let affectedSlugs: string[] = [];
  if (body.slug?.trim()) {
    ({ affectedSlugs } = await pinBySlug(body.collectionId, body.slug.trim()));
  } else if (
    body.articleId &&
    (body.mode === "include" || body.mode === "exclude" || body.mode === "clear")
  ) {
    const mode = body.mode === "clear" ? null : body.mode;
    ({ affectedSlugs } = await applyOverride(body.collectionId, body.articleId, mode));
  } else {
    return Response.json({ error: "articleId+mode or slug required." }, { status: 400 });
  }

  revalidateTag(TAGS.collections, "max");
  revalidateTag(TAGS.articles, "max");
  for (const s of affectedSlugs) revalidateTag(TAGS.collection(s), "max");
  return Response.json({ ok: true });
}
