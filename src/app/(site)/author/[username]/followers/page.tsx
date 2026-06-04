import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicProfile } from "@/lib/queries";
import { getFollowers } from "@/lib/social";
import { PeopleList } from "@/components/people-list";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  return { title: `${username}'s followers` };
}

export default function FollowersPage({ params }: { params: Promise<{ username: string }> }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="leader mt-2 h-64 rounded-2xl" />}>
        {params.then(({ username }) => (
          <FollowersView username={username} />
        ))}
      </Suspense>
    </div>
  );
}

async function FollowersView({ username }: { username: string }) {
  const profile = await getPublicProfile(username);
  if (!profile) notFound();
  const people = await getFollowers(profile.id);

  return (
    <>
      <Link href={`/author/${username}`} className="text-sm text-accent-bright hover:text-accent">
        ← {profile.display_name}
      </Link>
      <h1 className="page-title mb-5 mt-2 text-snow">Followers</h1>
      <PeopleList people={people} empty={`No one follows @${username} yet.`} />
    </>
  );
}
