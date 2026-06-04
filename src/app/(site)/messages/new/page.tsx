import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { NewMessage } from "@/components/new-message";

export const metadata: Metadata = { title: "New message" };
export const unstable_instant = false;

export default async function NewMessagePage() {
  await requireProfile();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/messages" className="text-sm text-accent-bright hover:text-accent">
        ← Messages
      </Link>
      <h1 className="mb-5 mt-2 font-display text-2xl font-bold text-snow">New message</h1>
      <NewMessage />
    </div>
  );
}
