import { requireProfile } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { livekitConfigured, mintVoiceToken } from "@/lib/livekit";

// Mints a LiveKit token for a voice channel the caller is a member of.
// GET /api/livekit/token?channel=<channelId>
export async function GET(request: Request) {
  const profile = await requireProfile();
  if (!livekitConfigured()) {
    return Response.json({ error: "Voice isn't configured yet." }, { status: 503 });
  }
  const channelId = new URL(request.url).searchParams.get("channel");
  if (!channelId) return Response.json({ error: "channel required." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: channel } = await supabase
    .from("channels")
    .select("id, kind, server_id")
    .eq("id", channelId)
    .maybeSingle();
  if (!channel || channel.kind !== "voice") {
    return Response.json({ error: "Not a voice channel." }, { status: 404 });
  }
  const { data: member } = await supabase
    .from("server_members")
    .select("user_id")
    .eq("server_id", channel.server_id)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (!member) return Response.json({ error: "Join the server first." }, { status: 403 });

  const { token, url } = await mintVoiceToken({
    identity: profile.id,
    name: profile.display_name,
    room: channelId,
  });
  return Response.json({ token, url });
}
