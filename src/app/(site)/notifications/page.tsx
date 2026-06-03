import Link from "next/link";
import type { Metadata } from "next";
import { format } from "date-fns";
import { requireProfile } from "@/lib/dal";
import { getNotifications } from "@/lib/social";
import { markAllNotificationsRead } from "@/lib/actions/notifications";
import { Avatar } from "@/components/avatar";
import type { NotificationKind, NotificationWithContext } from "@/lib/database.types";

export const metadata: Metadata = { title: "Notifications" };
export const unstable_instant = false;

const VERB: Record<NotificationKind, string> = {
  reply: "replied to you",
  mention: "mentioned you",
  reaction: "reacted to your article",
  comment_vote: "upvoted your comment",
  follow: "started following you",
};

export default async function NotificationsPage() {
  const profile = await requireProfile();
  const items = await getNotifications(profile.id, 50);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">Notifications</h1>
        {items.some((n) => !n.read_at) && (
          <form action={markAllNotificationsRead}>
            <button className="text-sm font-medium text-accent-bright hover:text-accent">Mark all read</button>
          </form>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
          Nothing yet. Follow people and join discussions to get notified here.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((n) => (
            <NotificationRow key={n.id} n={n} />
          ))}
        </ul>
      )}
    </div>
  );
}

function verbFor(n: NotificationWithContext): string {
  if (n.post_id) {
    if (n.kind === "reply") return "replied to your post";
    if (n.kind === "reaction") return "liked your post";
    if (n.kind === "mention") return "mentioned you in a post";
  }
  return VERB[n.kind];
}

function NotificationRow({ n }: { n: NotificationWithContext }) {
  const href = n.post_id
    ? `/post/${n.post_id}`
    : n.article
      ? `/article/${n.article.slug}`
      : `/author/${n.actor.username}`;
  return (
    <li>
      <Link
        href={href}
        className={`flex items-start gap-3 rounded-xl border p-4 transition hover:border-accent/40 ${
          n.read_at ? "border-line" : "border-accent/30 bg-accent/5"
        }`}
      >
        <Avatar name={n.actor.display_name} src={n.actor.avatar_url} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-[#cdcdd4]">
            <span className="font-medium text-snow">{n.actor.display_name}</span> {verbFor(n)}
            {n.article && <span className="text-muted"> · {n.article.title}</span>}
          </p>
          <p className="mt-0.5 text-xs text-muted">{format(new Date(n.created_at), "MMM d, yyyy · h:mm a")}</p>
        </div>
        {!n.read_at && <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-accent-bright" />}
      </Link>
    </li>
  );
}
