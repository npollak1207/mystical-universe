import { bearerUser, unauthorized } from "@/lib/api-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/** Store (or refresh) the caller's APNs device token. */
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();

  let body: { token?: string; platform?: string };
  try { body = await request.json(); } catch { return Response.json({ error: "Bad request." }, { status: 400 }); }
  const token = body.token?.trim();
  if (!token) return Response.json({ error: "token required." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  await admin.from("device_tokens").upsert(
    { token, user_id: user.id, platform: body.platform ?? "ios", updated_at: new Date().toISOString() },
    { onConflict: "token" },
  );
  return Response.json({ ok: true });
}

/** Remove a token (on sign-out). */
export async function DELETE(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  const token = new URL(request.url).searchParams.get("token");
  if (!token) return Response.json({ error: "token required." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  await admin.from("device_tokens").delete().eq("token", token).eq("user_id", user.id);
  return Response.json({ ok: true });
}
