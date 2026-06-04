import { bearerUser, isStaffRole, unauthorized } from "@/lib/api-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { importChannelVideos } from "@/lib/articles-core";

/** Import recent uploads from a YouTube channel's RSS feed as draft articles.
 *  Staff only; the drafts are owned by the calling user. */
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  let body: { channelId?: string };
  try { body = await request.json(); } catch { body = {}; }
  const channelId = body.channelId?.trim()
    || process.env.YOUTUBE_CHANNEL_ID
    || process.env.NEXT_PUBLIC_YOUTUBE_CHANNEL_ID;
  if (!channelId) return Response.json({ error: "No channel id." }, { status: 400 });

  try {
    const created = await importChannelVideos(createSupabaseAdminClient(), user.id, channelId);
    return Response.json({ created });
  } catch {
    return Response.json({ error: "Import failed." }, { status: 502 });
  }
}
