import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createSupabasePublicClient } from "@/lib/supabase/server";
import { getArticlesByAuthor } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import type { Profile } from "@/lib/database.types";

async function getAuthor(username: string): Promise<Profile | null> {
  "use cache";
  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("profiles").select("*").eq("username", username).single();
  return (data as Profile) ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const author = await getAuthor(username);
  return { title: author?.display_name ?? "Author" };
}

export default function AuthorPage({ params }: { params: Promise<{ username: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-cloud" />}>
        {params.then(({ username }) => (
          <AuthorView username={username} />
        ))}
      </Suspense>
    </div>
  );
}

async function AuthorView({ username }: { username: string }) {
  const author = await getAuthor(username);
  if (!author) notFound();

  const articles = await getArticlesByAuthor(username, 40);

  return (
    <>
      <header className="flex items-center gap-4 border-b border-line pb-6">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-grape/10 text-2xl text-grape">
          {author.display_name.charAt(0).toUpperCase()}
        </span>
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">{author.display_name}</h1>
          <p className="text-sm text-ink-400">@{author.username}</p>
          {author.bio && <p className="mt-2 max-w-2xl text-ink-400">{author.bio}</p>}
        </div>
      </header>

      {articles.length === 0 ? (
        <p className="mt-10 text-center text-ink-400">No published articles yet.</p>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((a) => (
            <ArticleCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </>
  );
}
