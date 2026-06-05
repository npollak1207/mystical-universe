import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { livekitConfigured, mintVoiceToken } from "@/lib/livekit";

// LiveKit token for a DM call room (`call:<conversationId>`), gated on the
// caller being a participant of the conversation.
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!livekitConfigured()) return Response.json({ error: "Voice isn't configured yet." }, { status: 503 });

  let body: { conversationId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.conversationId) return Response.json({ error: "conversationId required." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: member } = await admin
    .from("conversation_participants")
    .select("user_id")
    .eq("conversation_id", body.conversationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member) return Response.json({ error: "Not in this conversation." }, { status: 403 });

  const { data: prof } = await admin.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const { token, url } = await mintVoiceToken({
    identity: user.id,
    name: (prof?.display_name as string) || "Member",
    room: `call:${body.conversationId}`,
  });
  return Response.json({ token, url });
}
