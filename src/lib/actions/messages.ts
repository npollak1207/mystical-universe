"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";

/** Open (or create) a 1:1 conversation with another user, then go to it. */
export async function startConversation(formData: FormData) {
  const profile = await requireProfile();
  const targetId = formData.get("userId") as string;
  if (!targetId || targetId === profile.id) redirect("/messages");
  const supabase = await createSupabaseServerClient();

  // Find an existing shared conversation.
  const { data: mine } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", profile.id);
  const myConvs = (mine ?? []).map((r) => (r as { conversation_id: string }).conversation_id);

  let convId: string | null = null;
  if (myConvs.length) {
    const { data: shared } = await supabase
      .from("conversation_participants")
      .select("conversation_id")
      .eq("user_id", targetId)
      .in("conversation_id", myConvs)
      .limit(1)
      .maybeSingle();
    convId = (shared as { conversation_id: string } | null)?.conversation_id ?? null;
  }

  if (!convId) {
    // Generate the id ourselves: the conversations SELECT policy requires
    // membership, so an `insert().select()` readback returns nothing until
    // participants exist — leaving us with a null id and a bogus redirect.
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("conversations").insert({ id: newId });
    if (!error) {
      await supabase.from("conversation_participants").insert([
        { conversation_id: newId, user_id: profile.id },
        { conversation_id: newId, user_id: targetId },
      ]);
      convId = newId;
    }
  }

  redirect(convId ? `/messages/${convId}` : "/messages");
}

/**
 * Send a message in a conversation the current user belongs to.
 *
 * Accepts an optional client-generated `id` so the sender's optimistic bubble
 * and the realtime INSERT echo reconcile to the same row (no duplicate). No
 * `refresh()` — the thread appends optimistically and via realtime.
 */
export async function sendMessage(formData: FormData) {
  const profile = await requireProfile();
  const conversationId = formData.get("conversationId") as string;
  const id = (formData.get("id") as string) || undefined;
  const body = ((formData.get("body") as string) ?? "").trim();
  if (!body) return;
  const supabase = await createSupabaseServerClient();
  await supabase.from("messages").insert({
    ...(id ? { id } : {}),
    conversation_id: conversationId,
    sender_id: profile.id,
    body: body.slice(0, 4000),
  });
  await markRead(supabase, conversationId, profile.id);
}

/** Mark a conversation read up to now for the current user. */
export async function markConversationRead(conversationId: string) {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  await markRead(supabase, conversationId, profile.id);
}

async function markRead(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  conversationId: string,
  userId: string,
) {
  await supabase
    .from("conversation_participants")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("user_id", userId);
}
