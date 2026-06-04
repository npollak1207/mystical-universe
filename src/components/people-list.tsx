import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { FollowControl } from "@/components/follow-control";
import type { ProfileCard } from "@/lib/social";

/** Shared list of profiles (followers / following / search people). */
export function PeopleList({ people, empty = "No one here yet." }: { people: ProfileCard[]; empty?: string }) {
  if (people.length === 0) return <p className="py-8 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-3">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
          <Link href={`/author/${p.username}`} className="flex-none">
            <Avatar name={p.display_name} src={p.avatar_url} size={44} />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={`/author/${p.username}`} className="block truncate font-medium text-snow hover:underline">
              {p.display_name}
            </Link>
            <p className="truncate text-xs text-muted">@{p.username}</p>
            {p.bio && <p className="mt-0.5 line-clamp-1 text-sm text-muted">{p.bio}</p>}
          </div>
          <FollowControl targetType="user" targetId={p.id} size="sm" />
        </li>
      ))}
    </ul>
  );
}
