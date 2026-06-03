import { revalidateTag } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { TAGS } from "@/lib/queries";

// Reads request headers, so it always runs at request time (never prerendered).

/** Reject unless the caller presents the configured CRON_SECRET. */
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // fail closed if unconfigured
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Publishes drafts whose scheduled_at has arrived. Wire to a cron schedule
 * (see vercel.json) so scheduled articles go live automatically.
 */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("articles")
    .update({ status: "published", published_at: now, scheduled_at: null })
    .eq("status", "draft")
    .is("deleted_at", null)
    .not("scheduled_at", "is", null)
    .lte("scheduled_at", now)
    .select("id");

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const published = data?.length ?? 0;
  if (published > 0) revalidateTag(TAGS.articles, "max");

  return Response.json({ published });
}
