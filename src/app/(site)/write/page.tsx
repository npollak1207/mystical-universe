import Link from "next/link";
import type { Metadata } from "next";
import { format } from "date-fns";
import { requireProfile } from "@/lib/dal";
import { getOwnArticles } from "@/lib/social";
import { Pen } from "@/components/icons";

export const metadata: Metadata = { title: "Your articles" };
export const unstable_instant = false;

const KIND_LABEL: Record<string, string> = { standard: "Article", review: "Review", list: "List" };

export default async function WriteHubPage() {
  const profile = await requireProfile();
  const articles = await getOwnArticles(profile.id);
  const drafts = articles.filter((a) => a.status !== "published");
  const published = articles.filter((a) => a.status === "published");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">Your articles</h1>
        <Link href="/write/new" className="btn-neon inline-flex items-center gap-1.5 px-4 py-2 text-sm">
          <Pen className="h-4 w-4" /> Write new
        </Link>
      </div>

      {articles.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
          You haven&rsquo;t written anything yet. Hit <span className="text-accent-bright">Write new</span> to start a
          review, list, or long-form take.
        </p>
      ) : (
        <>
          <Section title="Drafts" articles={drafts} empty="No drafts." />
          <Section title="Published" articles={published} empty="Nothing published yet." />
        </>
      )}
    </div>
  );
}

function Section({
  title,
  articles,
  empty,
}: {
  title: string;
  articles: { id: string; slug: string; title: string; status: string; kind: string; updated_at: string }[];
  empty: string;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-display font-semibold text-snow">
        {title} <span className="text-muted">({articles.length})</span>
      </h2>
      {articles.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-line">
          {articles.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0 hover:bg-panel">
              <div className="min-w-0">
                <p className="truncate font-medium text-snow">{a.title}</p>
                <p className="text-xs text-muted">
                  {KIND_LABEL[a.kind] ?? "Article"} · updated {format(new Date(a.updated_at), "MMM d, yyyy")}
                </p>
              </div>
              <div className="flex flex-none items-center gap-3 text-sm">
                {a.status === "published" ? (
                  <Link href={`/article/${a.slug}`} className="text-muted hover:text-accent-bright">View</Link>
                ) : (
                  <Link href={`/preview/${a.id}`} className="text-muted hover:text-accent-bright">Preview</Link>
                )}
                <Link href={`/write/${a.id}`} className="text-accent-bright hover:text-accent-bright">Edit</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
