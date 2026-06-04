import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { getConversations } from "@/lib/social";
import { MessagesInbox } from "@/components/messages-inbox";

export const metadata: Metadata = { title: "Messages" };
export const unstable_instant = false;

export default async function MessagesPage() {
  const profile = await requireProfile();
  const conversations = await getConversations(profile.id);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-snow">Messages</h1>
      <MessagesInbox conversations={conversations} />
    </div>
  );
}
