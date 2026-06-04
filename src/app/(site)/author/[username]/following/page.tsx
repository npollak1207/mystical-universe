import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicProfile } from "@/lib/queries";
import { getFollowing } from "@/lib/social";
import { PeopleList } from "@/components/people-list";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  return { title: `Who ${username} follows` };
}

export default async function FollowingPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const profile = await getPublicProfile(username);
  if (!profile) notFound();
  const people = await getFollowing(profile.id);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link href={`/author/${username}`} className="text-sm text-accent-bright hover:text-accent">
        ← {profile.display_name}
      </Link>
      <h1 className="page-title mb-5 mt-2 text-snow">Following</h1>
      <PeopleList people={people} empty={`@${username} isn't following anyone yet.`} />
    </div>
  );
}
