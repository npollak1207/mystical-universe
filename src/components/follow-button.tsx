"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleFollow } from "@/lib/actions/follows";
import { cn } from "@/lib/utils";
import type { FollowTarget } from "@/lib/database.types";

export function FollowButton({
  targetType,
  targetId,
  initialFollowing,
  signedIn,
  size = "md",
  labels = { follow: "Follow", following: "Following" },
}: {
  targetType: FollowTarget;
  targetId: string;
  initialFollowing: boolean;
  signedIn: boolean;
  size?: "sm" | "md";
  labels?: { follow: string; following: string };
}) {
  const [following, setFollowing] = useState(initialFollowing);
  const [pending, startTransition] = useTransition();
  const [hover, setHover] = useState(false);
  const router = useRouter();

  function onClick() {
    if (!signedIn) {
      router.push("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }
    setFollowing((f) => !f);
    startTransition(async () => {
      const { following: next } = await toggleFollow(targetType, targetId);
      setFollowing(next);
    });
  }

  const pad = size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm";
  const label = following ? (hover ? "Unfollow" : labels.following) : labels.follow;

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      disabled={pending}
      aria-pressed={following}
      className={cn(
        "rounded-full font-semibold transition disabled:opacity-60",
        pad,
        following
          ? "border border-line text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
          : "btn-neon",
      )}
    >
      {label}
    </button>
  );
}
