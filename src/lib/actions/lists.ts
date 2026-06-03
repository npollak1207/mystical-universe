"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { slugify } from "@/lib/utils";

const ListSchema = z.object({
  title: z.string().min(1, "Give your list a name.").max(160),
  description: z.string().max(1000).optional(),
  isPublic: z.boolean().default(true),
});

async function uniqueListSlug(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  ownerId: string,
  base: string,
): Promise<string> {
  const root = base || "list";
  let candidate = root;
  let n = 1;
  while (n < 50) {
    const { data } = await supabase
      .from("user_lists")
      .select("id")
      .eq("owner_id", ownerId)
      .eq("slug", candidate)
      .maybeSingle();
    if (!data) return candidate;
    n += 1;
    candidate = `${root}-${n}`;
  }
  return `${root}-${n}`;
}

/** Create a new list and jump to it. */
export async function createList(formData: FormData) {
  const profile = await requireProfile();
  const parsed = ListSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? undefined,
    isPublic: formData.get("isPublic") !== "false",
  });
  if (!parsed.success) redirect("/lists");
  const p = parsed.data;

  const supabase = await createSupabaseServerClient();
  const slug = await uniqueListSlug(supabase, profile.id, slugify(p.title));
  const { data } = await supabase
    .from("user_lists")
    .insert({
      owner_id: profile.id,
      slug,
      title: p.title,
      description: p.description || null,
      is_public: p.isPublic,
    })
    .select("id")
    .single();

  redirect(data?.id ? `/list/${data.id}` : "/lists");
}

export async function deleteList(formData: FormData) {
  const profile = await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("user_lists").delete().eq("id", id).eq("owner_id", profile.id);
  redirect("/lists");
}

/** Add a title to one of the current user's lists (idempotent). */
export async function addTitleToList(listId: string, titleId: string): Promise<void> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  // Confirm ownership (RLS also enforces).
  const { data: list } = await supabase
    .from("user_lists")
    .select("id")
    .eq("id", listId)
    .eq("owner_id", profile.id)
    .maybeSingle();
  if (!list) return;
  await supabase
    .from("user_list_items")
    .upsert({ list_id: listId, title_id: titleId }, { onConflict: "list_id,title_id" });
  refresh();
}

export async function removeTitleFromList(formData: FormData) {
  await requireProfile();
  const listId = formData.get("listId") as string;
  const titleId = formData.get("titleId") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("user_list_items").delete().eq("list_id", listId).eq("title_id", titleId);
  refresh();
}
