import { revalidateTag } from "next/cache";
import { bearerUser, isStaffRole, unauthorized } from "@/lib/api-auth";
import { TAGS } from "@/lib/queries";
import { CollectionRulesSchema } from "@/lib/collection-rules";
import { upsertCollection, removeCollection } from "@/lib/collection-admin";
import type { CollectionRules, CollectionSortMode } from "@/lib/database.types";

// Native-app collection authoring. Writes go through here (not direct PostgREST)
// so the membership sync runs server-side, exactly like the web studio.

const SORT_MODES = new Set(["newest", "oldest", "top_score", "most_viewed", "title_az"]);

function revalidate(slug: string | undefined, affectedSlugs: string[]) {
  revalidateTag(TAGS.collections, "max");
  revalidateTag(TAGS.articles, "max");
  if (slug) revalidateTag(TAGS.collection(slug), "max");
  for (const s of affectedSlugs) revalidateTag(TAGS.collection(s), "max");
}

export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  let body: {
    id?: string;
    name?: string;
    description?: string;
    coverImageUrl?: string;
    sortOrder?: number;
    sortMode?: string;
    maxItems?: number | null;
    rules?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.name?.trim()) return Response.json({ error: "Name is required." }, { status: 400 });

  let rules: CollectionRules | null = null;
  if (body.rules) {
    const parsed = CollectionRulesSchema.safeParse(body.rules);
    if (parsed.success && parsed.data.conditions.length) rules = parsed.data;
  }
  const sortMode = (typeof body.sortMode === "string" && SORT_MODES.has(body.sortMode)
    ? body.sortMode
    : "newest") as CollectionSortMode;
  const maxItems = typeof body.maxItems === "number" && body.maxItems > 0 ? Math.floor(body.maxItems) : null;

  const { id, slug, affectedSlugs } = await upsertCollection({
    id: body.id ?? null,
    name: body.name,
    description: body.description ?? "",
    coverImageUrl: body.coverImageUrl ?? "",
    sortOrder: typeof body.sortOrder === "number" ? body.sortOrder : 0,
    sortMode,
    maxItems,
    rules,
  });

  revalidate(slug, affectedSlugs);
  return Response.json({ id, slug });
}

export async function DELETE(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "id required." }, { status: 400 });

  await removeCollection(id);
  revalidate(undefined, []);
  return Response.json({ ok: true });
}
