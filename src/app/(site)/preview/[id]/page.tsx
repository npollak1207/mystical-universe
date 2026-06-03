import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ARTICLE_SELECT, mapArticle, type RawArticle } from "@/lib/queries";
import { Markdown } from "@/components/markdown";
import { VerdictBox } from "@/components/review";

// Previews are gated + draft-dependent — never prerender or index them.
export const unstable_instant = false;

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireProfile(); // any signed-in user can preview their own drafts
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  // Authenticated client → RLS lets owners/admins read their own drafts.
  const { data } = await supabase.from("articles").select(ARTICLE_SELECT).eq("id", id).maybeSingle();
  if (!data) notFound();
  const article = mapArticle(data as RawArticle);

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between rounded-xl border border-accent/40 bg-accent/10 px-4 py-2 text-sm">
        <span className="font-medium text-accent-bright">
          Preview — {article.status === "published" ? "live" : "draft (not public)"}
        </span>
        <Link href={`/studio/articles/${article.id}`} className="text-accent-bright hover:text-accent-bright">
          ← Back to editor
        </Link>
      </div>

      <header>
        <p className="kicker">
          {article.kind === "review" ? "Review" : article.kind === "list" ? "Ranked" : "Feature"}
          {article.category && (
            <>
              {" · "}
              <span>{article.category.name}</span>
            </>
          )}
        </p>
        <h1 className="mt-3 font-display text-[2rem] font-black leading-[1.04] tracking-[-0.025em] text-snow sm:text-[2.7rem]">
          {article.title}
        </h1>
        {article.dek && <p className="mt-4 text-xl leading-relaxed text-[#cdcdd4]">{article.dek}</p>}
      </header>

      {article.hero_image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={article.hero_image_url}
          alt=""
          className="mt-6 aspect-[16/9] w-full rounded-2xl border border-line object-cover"
        />
      )}

      <div className="mt-8">
        <VerdictBox article={article} />
        <Markdown content={article.body} numbered={article.kind === "list"} />
      </div>
    </article>
  );
}
