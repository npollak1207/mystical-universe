import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { sendVoipPush, apnsConfigured } from "@/lib/push";

// Ring the other participant(s) of a DM with a VoIP push so CallKit shows an
// incoming call. The caller opens the call room themselves via /api/m/calls/token.
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();

  let body: { conversationId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.conversationId) return Response.json({ error: "conversationId required." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: me } = await admin
    .from("conversation_participants")
    .select("user_id")
    .eq("conversation_id", body.conversationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) return Response.json({ error: "Not in this conversation." }, { status: 403 });

  const { data: parts } = await admin
    .from("conversation_participants")
    .select("user_id")
    .eq("conversation_id", body.conversationId);
  const others = ((parts ?? []) as { user_id: string }[]).map((p) => p.user_id).filter((id) => id !== user.id);
  if (others.length === 0 || !apnsConfigured()) return Response.json({ ok: true, rang: 0 });

  const [{ data: prof }, { data: tokens }] = await Promise.all([
    admin.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    admin.from("device_tokens").select("token").in("user_id", others).eq("platform", "ios-voip"),
  ]);
  const list = ((tokens ?? []) as { token: string }[]).map((t) => t.token);
  if (list.length) {
    const dead = await sendVoipPush(list, {
      type: "call",
      conversationId: body.conversationId,
      caller: (prof?.display_name as string) || "Someone",
      callId: globalThis.crypto.randomUUID(),
    });
    if (dead.length) await admin.from("device_tokens").delete().in("token", dead);
  }
  return Response.json({ ok: true, rang: list.length });
}
