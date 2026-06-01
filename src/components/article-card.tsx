import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import type { ArticleWithRelations } from "@/lib/database.types";
import { cn } from "@/lib/utils";
import { ScoreBadge } from "@/components/review";

function ScoreOverlay({ article }: { article: ArticleWithRelations }) {
  if (article.kind !== "review" || article.review_score == null) return null;
  return (
    <div className="absolute right-2 top-2 z-10 drop-shadow">
      <ScoreBadge score={article.review_score} size="sm" />
    </div>
  );
}

/** Branded placeholder shown when an article has no hero image. */
function FallbackArt({ article }: { article: ArticleWithRelations }) {
  return (
    <div className="fallback-art" aria-hidden>
      <span>{(article.category?.name ?? article.title).charAt(0).toUpperCase()}</span>
    </div>
  );
}

function CategoryChip({ article }: { article: ArticleWithRelations }) {
  if (!article.category) return null;
  return (
    <span
      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{
        color: article.category.accent_color,
        backgroundColor: `${article.category.accent_color}1f`,
      }}
    >
      {article.category.name}
    </span>
  );
}

function MetaLine({
  article,
  tone = "light",
}: {
  article: ArticleWithRelations;
  tone?: "light" | "dark";
}) {
  const muted = tone === "dark" ? "text-white/75" : "text-ink-400";
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs", muted)}>
      <CategoryChip article={article} />
      <span>{article.reading_minutes} min read</span>
      {article.published_at && (
        <>
          <span aria-hidden>·</span>
          <span>{format(new Date(article.published_at), "MMM d, yyyy")}</span>
        </>
      )}
      {article.comment_count > 0 && (
        <>
          <span aria-hidden>·</span>
          <span>{article.comment_count} comment{article.comment_count === 1 ? "" : "s"}</span>
        </>
      )}
    </div>
  );
}

export function FeatureCard({ article }: { article: ArticleWithRelations }) {
  return (
    <Link
      href={`/article/${article.slug}`}
      className="sketch group relative block overflow-hidden rounded-2xl border border-line shadow-sm transition hover:shadow-[0_24px_50px_-20px_rgba(109,60,245,0.45)]"
    >
      <div className="relative aspect-[16/9] w-full bg-cloud">
        {article.hero_image_url ? (
          <Image
            src={article.hero_image_url}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 66vw"
            className="object-cover transition duration-500 group-hover:scale-105"
            priority
          />
        ) : (
          <FallbackArt article={article} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-transparent" />
        <ScoreOverlay article={article} />
      </div>
      <div className="absolute inset-x-0 bottom-0 p-6">
        <MetaLine article={article} tone="dark" />
        <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-white sm:text-3xl">
          {article.title}
        </h2>
        {article.dek && (
          <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-white/80">{article.dek}</p>
        )}
      </div>
    </Link>
  );
}

export function ArticleCard({
  article,
  className,
}: {
  article: ArticleWithRelations;
  className?: string;
}) {
  return (
    <Link
      href={`/article/${article.slug}`}
      className={cn("card sketch group flex flex-col overflow-hidden", className)}
    >
      <div className="img-grade relative aspect-[16/9] w-full overflow-hidden bg-cloud">
        {article.hero_image_url ? (
          <Image
            src={article.hero_image_url}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <FallbackArt article={article} />
        )}
        <ScoreOverlay article={article} />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <MetaLine article={article} />
        <h3 className="font-display text-lg font-semibold leading-snug text-ink transition group-hover:text-grape">
          {article.title}
        </h3>
        {article.dek && <p className="line-clamp-2 text-sm text-ink-400">{article.dek}</p>}
        <span className="mt-auto pt-2 text-xs text-ink-400">
          By {article.author.display_name}
        </span>
      </div>
    </Link>
  );
}
