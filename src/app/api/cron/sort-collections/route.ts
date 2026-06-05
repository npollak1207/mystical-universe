import { revalidateTag } from "next/cache";
import { TAGS } from "@/lib/queries";
import { syncAllCollections } from "@/lib/collection-sort";

// Reads request headers, so it always runs at request time (never prerendered).

/** Reject unless the caller presents the configured CRON_SECRET. */
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // fail closed if unconfigured
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Smart collections: recompute article_collections from every collection's
 * rules. The save actions already do targeted recomputes on create/edit; this
 * is the full reconcile that keeps things correct over time (e.g. date-based
 * rules) and repairs any drift. Wire to a schedule in vercel.json.
 */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { inserted, deleted, reordered, affectedSlugs, skipped } = await syncAllCollections();

  if (inserted > 0 || deleted > 0 || reordered > 0) {
    revalidateTag(TAGS.collections, "max");
    revalidateTag(TAGS.articles, "max");
    for (const slug of affectedSlugs) revalidateTag(TAGS.collection(slug), "max");
  }

  return Response.json({ skipped: !!skipped, inserted, deleted, reordered, collections: affectedSlugs.length });
}
