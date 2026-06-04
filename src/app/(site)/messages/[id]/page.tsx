import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/dal";
import { getConversation } from "@/lib/social";
import { Avatar } from "@/components/avatar";
import { MessageThread } from "@/components/message-thread";

export const metadata: Metadata = { title: "Conversation" };
export const unstable_instant = false;

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile();
  const { id } = await params;
  const conv = await getConversation(id, profile.id);
  if (!conv) notFound();

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-3 flex items-center gap-3">
        <Link href="/messages" className="text-sm text-muted hover:text-accent-bright">←</Link>
        {conv.other && (
          <Link href={`/author/${conv.other.username}`} className="flex items-center gap-2">
            <Avatar name={conv.other.display_name} src={conv.other.avatar_url} size={32} />
            <span className="font-semibold text-snow">{conv.other.display_name}</span>
          </Link>
        )}
      </div>
      <div className="rounded-2xl border border-line bg-panel p-3">
        <MessageThread
          conversationId={id}
          initialMessages={conv.messages}
          meId={profile.id}
          otherLastReadAt={conv.otherLastReadAt}
        />
      </div>
    </div>
  );
}
