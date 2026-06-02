import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import type { ArticleWithRelations } from "@/lib/database.types";
import { cn } from "@/lib/utils";
import { ScoreBadge } from "@/components/review";
import { Chip } from "@/components/ui/chip";

function ScoreOverlay({ article }: { article: ArticleWithRelations }) {
  if (article.kind !== "review" || article.review_score == null) return null;
  return (
    <div className="absolute right-2.5 top-2.5 z-10 drop-shadow">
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

function MetaLine({
  article,
  tone = "light",
}: {
  article: ArticleWithRelations;
  tone?: "light" | "dark";
}) {
  const muted = tone === "dark" ? "text-white/75" : "text-muted";
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs", muted)}>
      {article.category && <Chip color={article.category.accent_color}>{article.category.name}</Chip>}
      <span>{article.reading_minutes} min read</span>
      {article.published_at && (
        <>
          <span aria-hidden>·</span>
          <span>{format(new Date(article.published_at), "MMM d, yyyy")}</span>
        </>
      )}
    </div>
  );
}

export function FeatureCard({ article }: { article: ArticleWithRelations }) {
  return (
    <Link
      href={`/article/${article.slug}`}
      className="group relative flex min-h-[330px] items-end overflow-hidden rounded-2xl border border-line p-7 transition hover:border-accent"
    >
      <div className="absolute inset-0 bg-faint">
        {article.hero_image_url ? (
          <Image
            src={article.hero_image_url}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 66vw"
            className="object-cover transition duration-500 group-hover:scale-[1.03]"
            priority
          />
        ) : (
          <FallbackArt article={article} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/55 to-transparent" />
      </div>
      <ScoreOverlay article={article} />
      <div className="relative z-10 max-w-[34ch]">
        <MetaLine article={article} tone="dark" />
        <h2 className="mt-2.5 font-display text-2xl font-extrabold leading-[1.05] text-white sm:text-[1.9rem]">
          {article.title}
        </h2>
        {article.dek && (
          <p className="mt-2 line-clamp-2 text-sm text-white/80">{article.dek}</p>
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
      className={cn("card group flex flex-col", className)}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-faint">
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
        <h3 className="font-display text-lg font-bold leading-snug text-snow transition group-hover:text-accent-bright">
          {article.title}
        </h3>
        {article.dek && <p className="line-clamp-2 text-sm text-muted">{article.dek}</p>}
        <span className="mt-auto pt-2 text-xs text-muted">
          By {article.author.display_name}
        </span>
      </div>
    </Link>
  );
}
