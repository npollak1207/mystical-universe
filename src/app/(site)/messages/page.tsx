import Link from "next/link";
import type { Metadata } from "next";
import { formatDistanceToNowStrict } from "date-fns";
import { requireProfile } from "@/lib/dal";
import { getConversations } from "@/lib/social";
import { Avatar } from "@/components/avatar";

export const metadata: Metadata = { title: "Messages" };
export const unstable_instant = false;

export default async function MessagesPage() {
  const profile = await requireProfile();
  const conversations = await getConversations(profile.id);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-snow">Messages</h1>
      {conversations.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
          No conversations yet. Open someone&rsquo;s profile and tap “Message”.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className="flex items-center gap-3 p-4 transition hover:bg-panel">
                <Avatar name={c.other?.display_name ?? "?"} src={c.other?.avatar_url ?? null} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-snow">{c.other?.display_name ?? "Unknown"}</p>
                  {c.lastMessage && <p className="truncate text-sm text-muted">{c.lastMessage}</p>}
                </div>
                <span className="flex-none text-xs text-muted">
                  {formatDistanceToNowStrict(new Date(c.updatedAt), { addSuffix: false })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
