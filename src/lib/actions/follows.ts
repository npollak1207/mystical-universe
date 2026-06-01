"use server";

import { refresh, revalidateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { notify } from "@/lib/actions/notifications";
import { TAGS } from "@/lib/queries";
import type { FollowTarget } from "@/lib/database.types";

const TARGETS: FollowTarget[] = ["user", "category", "title", "tag"];

/** Toggle a follow of a user / category / title / tag for the current user. */
export async function toggleFollow(
  targetType: FollowTarget,
  targetId: string,
): Promise<{ following: boolean }> {
  const profile = await requireProfile();
  if (!TARGETS.includes(targetType)) return { following: false };
  // Don't let a user follow themselves.
  if (targetType === "user" && targetId === profile.id) return { following: false };

  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("follows")
    .select("target_id")
    .eq("follower_id", profile.id)
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .maybeSingle();

  let following: boolean;
  if (existing) {
    await supabase
      .from("follows")
      .delete()
      .eq("follower_id", profile.id)
      .eq("target_type", targetType)
      .eq("target_id", targetId);
    following = false;
  } else {
    await supabase.from("follows").insert({
      follower_id: profile.id,
      target_type: targetType,
      target_id: targetId,
    });
    following = true;
    if (targetType === "user") {
      await notify({ recipientId: targetId, actorId: profile.id, kind: "follow" });
    }
  }

  // Refresh follower counts on the affected profile page.
  if (targetType === "user") revalidateTag(TAGS.profileById(targetId), "max");
  refresh();
  return { following };
}
