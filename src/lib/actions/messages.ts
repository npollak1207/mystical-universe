"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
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
    const { data: conv } = await supabase.from("conversations").insert({}).select("id").single();
    convId = conv?.id ?? null;
    if (convId) {
      await supabase.from("conversation_participants").insert([
        { conversation_id: convId, user_id: profile.id },
        { conversation_id: convId, user_id: targetId },
      ]);
    }
  }

  redirect(convId ? `/messages/${convId}` : "/messages");
}

/** Send a message in a conversation the current user belongs to. */
export async function sendMessage(formData: FormData) {
  const profile = await requireProfile();
  const conversationId = formData.get("conversationId") as string;
  const body = ((formData.get("body") as string) ?? "").trim();
  if (!body) return;
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, sender_id: profile.id, body: body.slice(0, 4000) });
  await supabase
    .from("conversation_participants")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("user_id", profile.id);
  refresh();
}
