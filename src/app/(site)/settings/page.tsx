import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { ProfileEditor } from "@/components/profile-editor";

export const metadata: Metadata = { title: "Edit profile" };
// Per-user, cookie-aware — exempt from instant-nav validation.
export const unstable_instant = false;

export default async function SettingsPage() {
  const profile = await requireProfile();

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">Edit profile</h1>
        <Link href={`/author/${profile.username}`} className="text-sm font-medium text-accent-bright hover:text-accent-bright">
          View public profile →
        </Link>
      </div>
      <ProfileEditor profile={profile} />
    </div>
  );
}
