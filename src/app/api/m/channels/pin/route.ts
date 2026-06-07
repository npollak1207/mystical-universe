import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

// Native-app pin/unpin: managers only. Mirrors the web `togglePinMessage`
// action — pinning needs manager rights that the sender-only message RLS
// doesn't grant, so it runs server-side with the admin client.
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();

  let body: { channelId?: string; messageId?: string; pinned?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const { channelId, messageId, pinned } = body;
  if (!channelId || !messageId) return Response.json({ error: "Missing fields." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: ch } = await admin.from("channels").select("server_id").eq("id", channelId).maybeSingle();
  if (!ch) return Response.json({ error: "Channel not found." }, { status: 404 });

  const { data: mem } = await admin
    .from("server_members")
    .select("role")
    .eq("server_id", ch.server_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!mem || (mem.role !== "owner" && mem.role !== "admin")) {
    return Response.json({ error: "Not allowed." }, { status: 403 });
  }

  await admin
    .from("channel_messages")
    .update({ pinned_at: pinned ? new Date().toISOString() : null })
    .eq("id", messageId);
  return Response.json({ ok: true });
}
