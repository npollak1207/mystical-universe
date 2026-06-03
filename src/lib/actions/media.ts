"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/dal";

const MEDIA_PREFIX = "articles";

/** Permanently remove an uploaded file from the media bucket. */
export async function deleteMedia(formData: FormData) {
  await requireRole("author");
  const path = (formData.get("path") as string)?.trim();
  // Guard: only allow deleting from the uploads prefix we manage.
  if (!path || !path.startsWith(`${MEDIA_PREFIX}/`)) redirect("/studio/media");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.storage.from("media").remove([path]);
  if (error) throw new Error(error.message);

  redirect("/studio/media");
}
