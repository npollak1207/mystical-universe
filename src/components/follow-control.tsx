import { getCurrentProfile } from "@/lib/dal";
import { isFollowing } from "@/lib/social";
import { FollowButton } from "@/components/follow-button";
import type { FollowTarget } from "@/lib/database.types";

/** Server wrapper that resolves the viewer's follow state (dynamic). */
export async function FollowControl({
  targetType,
  targetId,
  size = "md",
  labels,
}: {
  targetType: FollowTarget;
  targetId: string;
  size?: "sm" | "md";
  labels?: { follow: string; following: string };
}) {
  const profile = await getCurrentProfile();
  // A user can't follow themselves — hide the button entirely.
  if (profile && targetType === "user" && profile.id === targetId) return null;

  const following = profile ? await isFollowing(profile.id, targetType, targetId) : false;

  return (
    <FollowButton
      targetType={targetType}
      targetId={targetId}
      initialFollowing={following}
      signedIn={Boolean(profile)}
      size={size}
      labels={labels}
    />
  );
}
