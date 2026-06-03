import Link from "next/link";
import { getCurrentProfile } from "@/lib/dal";
import { getSuggestedProfiles } from "@/lib/social";
import { Avatar } from "@/components/avatar";
import { FollowControl } from "@/components/follow-control";

/** Suggested-people module (server). Renders nothing if there's no one to suggest. */
export async function WhoToFollow({ limit = 5 }: { limit?: number }) {
  const viewer = await getCurrentProfile();
  const people = await getSuggestedProfiles(viewer?.id ?? null, limit);
  if (people.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="font-display font-semibold text-snow">Who to follow</h2>
      <ul className="mt-3 space-y-3">
        {people.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <Link href={`/author/${p.username}`} className="flex-none">
              <Avatar name={p.display_name} src={p.avatar_url} size={40} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/author/${p.username}`} className="block truncate text-sm font-medium text-snow hover:underline">
                {p.display_name}
              </Link>
              <p className="truncate text-xs text-muted">@{p.username}</p>
            </div>
            <FollowControl targetType="user" targetId={p.id} size="sm" />
          </li>
        ))}
      </ul>
    </div>
  );
}
