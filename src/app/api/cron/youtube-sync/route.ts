import { revalidateTag } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { importChannelVideos } from "@/lib/articles-core";
import { TAGS } from "@/lib/queries";

// Reads request headers, so it always runs at request time (never prerendered).

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Pulls new uploads from the configured channel's RSS feed and creates draft
 * articles (owned by the first admin). Idempotent — already-imported videos
 * are skipped. Wire to a cron schedule (see vercel.json).
 */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const channelId =
    process.env.YOUTUBE_CHANNEL_ID || process.env.NEXT_PUBLIC_YOUTUBE_CHANNEL_ID;
  if (!channelId) {
    return Response.json({ error: "No channel configured." }, { status: 400 });
  }

  const supabase = createSupabaseAdminClient();

  // Imported drafts need an owner — prefer an admin ('admin' sorts before
  // 'author' alphabetically), falling back to any author.
  const { data: owner } = await supabase
    .from("profiles")
    .select("id")
    .in("role", ["admin", "author"])
    .order("role", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!owner) {
    return Response.json({ error: "No staff account to own imports." }, { status: 400 });
  }

  let created: number;
  try {
    created = await importChannelVideos(supabase, owner.id, channelId);
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Feed fetch failed." },
      { status: 502 },
    );
  }

  if (created > 0) revalidateTag(TAGS.articles, "max");
  return Response.json({ created });
}
