"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { getPartyMessagesSince, type PartyMessage } from "@/lib/social";

const PartySchema = z.object({
  name: z.string().min(1).max(160),
  titleId: z.string().uuid().optional().or(z.literal("")),
  description: z.string().max(2000).optional(),
  scheduledAt: z.string().min(1),
});

/** Schedule a watch party (live discussion room) for a title. Host auto-RSVPs. */
export async function createParty(formData: FormData) {
  const profile = await requireProfile();
  const parsed = PartySchema.safeParse({
    name: formData.get("name"),
    titleId: formData.get("titleId") ?? "",
    description: (formData.get("description") as string) ?? "",
    scheduledAt: formData.get("scheduledAt"),
  });
  if (!parsed.success) redirect("/parties");
  const p = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("watch_parties")
    .insert({
      host_id: profile.id,
      name: p.name,
      title_id: p.titleId || null,
      description: p.description?.trim() || null,
      scheduled_at: new Date(p.scheduledAt).toISOString(),
    })
    .select("id")
    .single();

  if (data?.id) await supabase.from("watch_party_attendees").insert({ party_id: data.id, user_id: profile.id });
  redirect(data?.id ? `/party/${data.id}` : "/parties");
}

/** Edit a party (host/admin only — enforced by RLS). */
export async function updateParty(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const parsed = PartySchema.safeParse({
    name: formData.get("name"),
    titleId: formData.get("titleId") ?? "",
    description: (formData.get("description") as string) ?? "",
    scheduledAt: formData.get("scheduledAt"),
  });
  if (!parsed.success || !id) redirect(`/party/${id}`);
  const p = parsed.data;
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("watch_parties")
    .update({
      name: p.name,
      title_id: p.titleId || null,
      description: p.description?.trim() || null,
      scheduled_at: new Date(p.scheduledAt).toISOString(),
    })
    .eq("id", id);
  redirect(`/party/${id}`);
}

/** Cancel/delete a party (host/admin only — enforced by RLS). */
export async function cancelParty(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("watch_parties").delete().eq("id", id);
  redirect("/parties");
}

/** RSVP toggle: join or leave a party. */
export async function togglePartyRsvp(partyId: string): Promise<{ going: boolean }> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("watch_party_attendees")
    .select("user_id")
    .eq("party_id", partyId)
    .eq("user_id", profile.id)
    .maybeSingle();

  let going: boolean;
  if (existing) {
    await supabase.from("watch_party_attendees").delete().eq("party_id", partyId).eq("user_id", profile.id);
    going = false;
  } else {
    await supabase.from("watch_party_attendees").insert({ party_id: partyId, user_id: profile.id });
    going = true;
  }
  refresh();
  return { going };
}

/** Post a message into a watch party's live chat. */
export async function sendPartyMessage(formData: FormData) {
  const profile = await requireProfile();
  const partyId = formData.get("partyId") as string;
  const body = ((formData.get("body") as string) ?? "").trim();
  if (!body) return;
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("watch_party_messages")
    .insert({ party_id: partyId, user_id: profile.id, body: body.slice(0, 2000) });
  // No refresh(): the chat appends new messages from the realtime event.
}

/** Fetch hydrated messages newer than a timestamp (for the live chat to append). */
export async function loadPartyMessagesSince(partyId: string, afterIso: string): Promise<PartyMessage[]> {
  return getPartyMessagesSince(partyId, afterIso);
}
