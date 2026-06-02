import type { ArticleWithRelations } from "@/lib/database.types";

/** Tiered accent for a 0–10 score. */
function scoreColor(score: number): string {
  if (score >= 8) return "var(--color-accent)";
  if (score >= 6) return "var(--color-accent-bright)";
  if (score >= 4) return "var(--color-gold)";
  return "#ff5470";
}

export function ScoreBadge({
  score,
  size = "md",
}: {
  score: number;
  size?: "sm" | "md" | "lg";
}) {
  const color = scoreColor(score);
  const dims =
    size === "lg" ? "h-16 w-16 text-2xl" : size === "sm" ? "h-9 w-9 text-xs" : "h-12 w-12 text-lg";
  return (
    <span
      className={`inline-flex flex-none items-center justify-center rounded-full font-display font-bold tabular-nums text-white ${dims}`}
      style={{ background: color }}
      aria-label={`Score ${score} out of 10`}
    >
      {Number.isInteger(score) ? score : score.toFixed(1)}
    </span>
  );
}

export function VerdictBox({ article }: { article: ArticleWithRelations }) {
  if (article.kind !== "review") return null;
  const hasContent =
    article.review_score != null ||
    article.review_verdict ||
    (article.pros?.length ?? 0) > 0 ||
    (article.cons?.length ?? 0) > 0 ||
    article.where_to_watch;
  if (!hasContent) return null;

  return (
    <aside className="my-8 rounded-2xl border border-line border-l-[3px] border-l-accent bg-panel p-6">
      <div className="flex items-start gap-5">
        {article.review_score != null && <ScoreBadge score={article.review_score} size="lg" />}
        <div className="min-w-0">
          <p className="kicker">Our verdict</p>
          {article.review_verdict && (
            <p className="mt-1 font-display text-lg font-bold leading-snug text-snow">
              {article.review_verdict}
            </p>
          )}
          {article.where_to_watch && (
            <p className="mt-2 text-sm text-muted">
              <span className="font-semibold text-snow">Where to watch:</span>{" "}
              {article.where_to_watch}
            </p>
          )}
        </div>
      </div>

      {((article.pros?.length ?? 0) > 0 || (article.cons?.length ?? 0) > 0) && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {(article.pros?.length ?? 0) > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-bold text-accent-bright">What works</p>
              <ul className="space-y-1">
                {article.pros!.map((pro, i) => (
                  <li key={i} className="flex gap-2 text-sm text-[#cdcdd4]">
                    <span aria-hidden className="text-accent-bright">+</span>
                    {pro}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(article.cons?.length ?? 0) > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-bold text-[#ff5470]">What doesn&apos;t</p>
              <ul className="space-y-1">
                {article.cons!.map((con, i) => (
                  <li key={i} className="flex gap-2 text-sm text-[#cdcdd4]">
                    <span aria-hidden className="text-[#ff5470]">−</span>
                    {con}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
