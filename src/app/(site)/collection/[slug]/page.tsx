import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { getCollectionBySlug, getArticlesByCollection } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const collection = await getCollectionBySlug(slug);
  return { title: collection?.name ?? "Collection" };
}

export default function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-faint" />}>
        {params.then(({ slug }) => (
          <CollectionView slug={slug} />
        ))}
      </Suspense>
    </div>
  );
}

async function CollectionView({ slug }: { slug: string }) {
  const collection = await getCollectionBySlug(slug);
  if (!collection) notFound();

  const articles = await getArticlesByCollection(slug, 40);

  return (
    <>
      {collection.cover_image_url ? (
        <header className="relative aspect-[21/9] w-full overflow-hidden rounded-2xl bg-faint">
          <Image
            src={collection.cover_image_url}
            alt=""
            fill
            sizes="(max-width: 1152px) 100vw, 1152px"
            className="object-cover"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
          <div className="absolute bottom-0 left-0 p-6 sm:p-8">
            <p className="kicker text-white/80">Collection</p>
            <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
              {collection.name}
            </h1>
          </div>
        </header>
      ) : (
        <header className="border-b border-line pb-6">
          <p className="kicker text-accent-bright">Collection</p>
          <h1 className="mt-1 flex items-center gap-3 font-display text-3xl font-bold text-snow sm:text-4xl">
            <span className="inline-block h-5 w-1.5 rounded-full bg-[image:var(--brand-gradient)]" />
            {collection.name}
          </h1>
        </header>
      )}

      {collection.description && (
        <p className="mt-4 max-w-2xl text-[#cdcdd4]">{collection.description}</p>
      )}

      {articles.length === 0 ? (
        <p className="mt-10 text-center text-muted">Nothing in this collection yet.</p>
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
