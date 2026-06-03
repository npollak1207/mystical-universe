"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";

const PartySchema = z.object({
  name: z.string().min(1).max(160),
  titleId: z.string().uuid().optional().or(z.literal("")),
  scheduledAt: z.string().min(1),
});

/** Schedule a watch party (live discussion room) for a title. */
export async function createParty(formData: FormData) {
  const profile = await requireProfile();
  const parsed = PartySchema.safeParse({
    name: formData.get("name"),
    titleId: formData.get("titleId") ?? "",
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
      scheduled_at: new Date(p.scheduledAt).toISOString(),
    })
    .select("id")
    .single();
  redirect(data?.id ? `/party/${data.id}` : "/parties");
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
  refresh();
}
