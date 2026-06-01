"use server";

import { revalidateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { TAGS } from "@/lib/queries";

export type ProfileFormState =
  | { error?: string; fieldErrors?: Record<string, string[]>; ok?: boolean }
  | undefined;

const LinkSchema = z.object({
  label: z.string().trim().max(40),
  url: z.string().trim().url(),
});

const ProfileSchema = z.object({
  displayName: z.string().trim().min(2, "Name must be at least 2 characters.").max(60),
  bio: z.string().trim().max(400, "Bio is too long.").optional(),
  avatarUrl: z.string().trim().url().optional().or(z.literal("")),
  bannerUrl: z.string().trim().url().optional().or(z.literal("")),
});

export async function updateProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const profile = await requireProfile();

  const parsed = ProfileSchema.safeParse({
    displayName: formData.get("displayName"),
    bio: formData.get("bio") ?? undefined,
    avatarUrl: formData.get("avatarUrl") ?? "",
    bannerUrl: formData.get("bannerUrl") ?? "",
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  // Social links arrive as parallel labels[] / urls[] arrays from the form.
  const labels = formData.getAll("linkLabel").map(String);
  const urls = formData.getAll("linkUrl").map(String);
  const links: { label: string; url: string }[] = [];
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i]?.trim();
    if (!url) continue;
    const candidate = LinkSchema.safeParse({ label: labels[i] ?? "", url });
    if (candidate.success) links.push(candidate.data);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      bio: parsed.data.bio || null,
      avatar_url: parsed.data.avatarUrl || null,
      banner_url: parsed.data.bannerUrl || null,
      links,
    })
    .eq("id", profile.id);

  if (error) return { error: error.message };

  revalidateTag(TAGS.profile(profile.username), "max");
  return { ok: true };
}
