import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { livekitConfigured, mintVoiceToken } from "@/lib/livekit";

// Native-app variant: POST { channelId } with a bearer token.
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!livekitConfigured()) {
    return Response.json({ error: "Voice isn't configured yet." }, { status: 503 });
  }

  let body: { channelId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.channelId) return Response.json({ error: "channelId required." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: channel } = await admin
    .from("channels")
    .select("kind, server_id")
    .eq("id", body.channelId)
    .maybeSingle();
  if (!channel || channel.kind !== "voice") {
    return Response.json({ error: "Not a voice channel." }, { status: 404 });
  }
  const { data: member } = await admin
    .from("server_members")
    .select("user_id")
    .eq("server_id", channel.server_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member) return Response.json({ error: "Join the server first." }, { status: 403 });

  const { data: prof } = await admin.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const { token, url } = await mintVoiceToken({
    identity: user.id,
    name: (prof?.display_name as string) || "Member",
    room: body.channelId,
  });
  return Response.json({ token, url });
}
