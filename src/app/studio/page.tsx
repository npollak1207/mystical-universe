import Link from "next/link";
import { format } from "date-fns";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/dal";
import { deleteArticle } from "@/lib/actions/articles";
import { DeleteButton } from "@/components/delete-button";
import type { Article } from "@/lib/database.types";

const KIND_LABEL: Record<string, string> = { standard: "Article", review: "Review", list: "List" };

export default async function StudioHome({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const profile = await requireRole("author");
  const { q, status } = await searchParams;
  const supabase = await createSupabaseServerClient();

  // Admins see everything; authors see their own (RLS enforces this too).
  let query = supabase.from("articles").select("*").order("updated_at", { ascending: false });
  if (profile.role !== "admin") query = query.eq("author_id", profile.id);
  const { data } = await query;
  const all = (data ?? []) as Article[];

  // Stats from the full set.
  const published = all.filter((a) => a.status === "published");
  const drafts = all.filter((a) => a.status === "draft");
  const totalViews = all.reduce((n, a) => n + (a.view_count ?? 0), 0);
  const totalComments = all.reduce((n, a) => n + (a.comment_count ?? 0), 0);

  // Apply filters for the table.
  const term = (q ?? "").trim().toLowerCase();
  const articles = all.filter((a) => {
    if (status === "published" && a.status !== "published") return false;
    if (status === "draft" && a.status !== "draft") return false;
    if (term && !a.title.toLowerCase().includes(term)) return false;
    return true;
  });

  const tab = (key: string, lbl: string) => {
    const active = (status ?? "all") === key;
    const href = key === "all" ? "/studio" : `/studio?status=${key}`;
    return (
      <Link
        href={href}
        className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
          active ? "bg-grape/10 text-grape" : "text-ink-400 hover:text-grape"
        }`}
      >
        {lbl}
      </Link>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-ink">My articles</h1>
        <Link href="/studio/new" className="btn-neon px-4 py-2 text-sm">+ New</Link>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Published" value={published.length} />
        <Stat label="Drafts" value={drafts.length} />
        <Stat label="Total views" value={totalViews.toLocaleString()} />
        <Stat label="Comments" value={totalComments.toLocaleString()} />
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-full border border-line p-1">
          {tab("all", "All")}
          {tab("published", "Published")}
          {tab("draft", "Drafts")}
        </div>
        <form action="/studio" method="get" className="flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={q ?? ""}
            placeholder="Search titles…"
            className="rounded-full border border-line bg-white px-4 py-1.5 text-sm text-ink placeholder:text-ink-400/60 focus:border-grape focus:outline-none"
          />
        </form>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        {articles.length === 0 ? (
          <p className="p-8 text-center text-ink-400">
            {all.length === 0 ? "No articles yet. Write one or import your YouTube videos." : "No matches."}
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-haze text-xs uppercase tracking-wider text-ink-400">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Views</th>
                <th className="px-4 py-3 text-right">💬</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {articles.map((a) => (
                <tr key={a.id} className="hover:bg-haze">
                  <td className="px-4 py-3">
                    <span className="font-medium text-ink">{a.title}</span>
                    {a.source === "youtube" && (
                      <span className="ml-2 rounded bg-magenta/15 px-1.5 py-0.5 text-[10px] uppercase text-magenta">YT</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-400">{KIND_LABEL[a.kind] ?? "Article"}</td>
                  <td className="px-4 py-3">
                    <span className={a.status === "published" ? "rounded-full bg-grape/15 px-2 py-0.5 text-xs text-grape" : "rounded-full bg-cloud px-2 py-0.5 text-xs text-ink-400"}>
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-400">{(a.view_count ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-400">{a.comment_count ?? 0}</td>
                  <td className="px-4 py-3 text-ink-400">{format(new Date(a.updated_at), "MMM d, yyyy")}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      {a.status === "published" && (
                        <Link href={`/article/${a.slug}`} className="text-ink-400 hover:text-grape">View</Link>
                      )}
                      <Link href={`/studio/articles/${a.id}`} className="text-grape hover:text-magenta">Edit</Link>
                      <DeleteButton action={deleteArticle} id={a.id} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-line bg-haze p-4">
      <p className="font-display text-2xl font-bold text-ink">{value}</p>
      <p className="text-xs uppercase tracking-wider text-ink-400">{label}</p>
    </div>
  );
}
