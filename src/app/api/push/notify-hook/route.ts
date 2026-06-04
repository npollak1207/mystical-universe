import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { sendPush, apnsConfigured } from "@/lib/push";

// (Route handlers run on the Node.js runtime by default — required for the
// node:http2 / node:crypto APNs sender. An explicit `runtime` export conflicts
// with this project's Cache Components config, so it's omitted.)

/**
 * Delivers a push when a notification row is inserted. Wire this as a Supabase
 * **Database Webhook** (Table: notifications, Event: Insert, Type: HTTP POST)
 * pointing at this URL, with a header `x-push-secret: <PUSH_HOOK_SECRET>`.
 *
 * Because it fires off the DB row, it covers notifications created by BOTH the
 * web app and the iOS client.
 */
const TEXT: Record<string, string> = {
  reply: "replied to you",
  mention: "mentioned you",
  reaction: "reacted to your article",
  comment_vote: "upvoted your comment",
  follow: "followed you",
};

export async function POST(request: Request) {
  const secret = process.env.PUSH_HOOK_SECRET;
  if (!secret || request.headers.get("x-push-secret") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!apnsConfigured()) return Response.json({ ok: false, reason: "APNs not configured" });

  let record: { recipient_id?: string; actor_id?: string; kind?: string } | undefined;
  try { record = (await request.json())?.record; } catch { /* ignore */ }
  if (!record?.recipient_id || !record.actor_id || record.recipient_id === record.actor_id) {
    return Response.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  const [{ data: tokens }, { data: actor }, { count }] = await Promise.all([
    admin.from("device_tokens").select("token").eq("user_id", record.recipient_id),
    admin.from("profiles").select("display_name").eq("id", record.actor_id).maybeSingle(),
    admin.from("notifications").select("id", { count: "exact", head: true })
      .eq("recipient_id", record.recipient_id).is("read_at", null),
  ]);

  const list = (tokens ?? []).map((t) => t.token);
  if (list.length === 0) return Response.json({ ok: true });

  const name = actor?.display_name ?? "Someone";
  const dead = await sendPush(list, {
    title: "The Mystical Universe",
    body: `${name} ${TEXT[record.kind ?? ""] ?? "interacted with you"}`,
    badge: count ?? undefined,
  });
  if (dead.length) await admin.from("device_tokens").delete().in("token", dead);
  return Response.json({ ok: true, sent: list.length });
}
