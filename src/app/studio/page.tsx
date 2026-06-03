import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/dal";
import { getStaffProfiles } from "@/lib/queries";
import { ArticleTable } from "@/components/studio/article-table";
import { StudioSearch } from "@/components/studio/studio-search";
import { AuthorFilter } from "@/components/studio/author-filter";
import type { Article } from "@/lib/database.types";

const PAGE_SIZE = 20;
type StatusKey = "all" | "published" | "draft" | "scheduled" | "trash";

export default async function StudioHome({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string; author?: string }>;
}) {
  const profile = await requireRole("author");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = (["all", "published", "draft", "scheduled", "trash"].includes(sp.status ?? "")
    ? sp.status
    : "all") as StatusKey;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await createSupabaseServerClient();

  const mine = profile.role !== "admin"; // admins see everything; RLS enforces too
  // Admins can narrow to one author; non-admins are always scoped to themselves.
  const authorFilter = !mine && sp.author ? sp.author : null;
  const staff = mine ? [] : await getStaffProfiles();

  // Lightweight pass over every row (tiny columns) for accurate stat/tab counts.
  let statsQuery = supabase
    .from("articles")
    .select("status, scheduled_at, deleted_at, view_count, comment_count");
  if (mine) statsQuery = statsQuery.eq("author_id", profile.id);
  else if (authorFilter) statsQuery = statsQuery.eq("author_id", authorFilter);
  const { data: statRows } = await statsQuery;
  const rows = (statRows ?? []) as Pick<
    Article,
    "status" | "scheduled_at" | "deleted_at" | "view_count" | "comment_count"
  >[];
  const live = rows.filter((a) => !a.deleted_at);
  const counts = {
    all: live.length,
    published: live.filter((a) => a.status === "published").length,
    draft: live.filter((a) => a.status === "draft" && !a.scheduled_at).length,
    scheduled: live.filter((a) => a.status === "draft" && a.scheduled_at).length,
    trash: rows.filter((a) => a.deleted_at).length,
  };
  const totalViews = live.reduce((n, a) => n + (a.view_count ?? 0), 0);
  const totalComments = live.reduce((n, a) => n + (a.comment_count ?? 0), 0);

  // The paginated table query, filtered to the active tab.
  let query = supabase
    .from("articles")
    .select(
      "id, slug, title, kind, status, source, view_count, comment_count, updated_at, scheduled_at",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false });
  if (mine) query = query.eq("author_id", profile.id);
  else if (authorFilter) query = query.eq("author_id", authorFilter);
  if (status === "trash") query = query.not("deleted_at", "is", null);
  else query = query.is("deleted_at", null);
  if (status === "published") query = query.eq("status", "published");
  if (status === "draft") query = query.eq("status", "draft").is("scheduled_at", null);
  if (status === "scheduled") query = query.eq("status", "draft").not("scheduled_at", "is", null);
  if (q) query = query.ilike("title", `%${q}%`);

  const from = (page - 1) * PAGE_SIZE;
  const { data, count } = await query.range(from, from + PAGE_SIZE - 1);
  const articles = (data ?? []) as Parameters<typeof ArticleTable>[0]["articles"];
  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Preserve the current filters when building tab / page links.
  const linkFor = (next: Partial<{ status: StatusKey; page: number }>) => {
    const u = new URLSearchParams();
    const s = next.status ?? status;
    if (s !== "all") u.set("status", s);
    if (q) u.set("q", q);
    if (authorFilter) u.set("author", authorFilter);
    const p = next.page ?? 1;
    if (p > 1) u.set("page", String(p));
    const qs = u.toString();
    return qs ? `/studio?${qs}` : "/studio";
  };

  const tab = (key: StatusKey, lbl: string) => {
    const active = status === key;
    return (
      <Link
        href={linkFor({ status: key })}
        className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
          active ? "bg-accent/10 text-accent-bright" : "text-muted hover:text-accent-bright"
        }`}
      >
        {lbl} <span className="tabular-nums opacity-70">{counts[key]}</span>
      </Link>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">My articles</h1>
        <Link href="/studio/new" className="btn-neon px-4 py-2 text-sm">
          + New
        </Link>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Published" value={counts.published} />
        <Stat label="Drafts" value={counts.draft} />
        <Stat label="Total views" value={totalViews.toLocaleString()} />
        <Stat label="Comments" value={totalComments.toLocaleString()} />
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-full border border-line p-1">
          {tab("all", "All")}
          {tab("published", "Published")}
          {tab("draft", "Drafts")}
          {tab("scheduled", "Scheduled")}
          {tab("trash", "Trash")}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!mine && <AuthorFilter staff={staff} />}
          <StudioSearch />
        </div>
      </div>

      <div className="mt-4">
        {articles.length === 0 ? (
          <p className="rounded-2xl border border-line p-8 text-center text-muted">
            {counts.all === 0 && status === "all"
              ? "No articles yet. Write one or import your YouTube videos."
              : q
                ? "No matches."
                : "Nothing here."}
          </p>
        ) : (
          <ArticleTable articles={articles} trash={status === "trash"} returnTo={linkFor({ page })} />
        )}
      </div>

      {/* Pagination */}
      {pageCount > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm">
          <span className="text-muted">
            Page {page} of {pageCount} · {total.toLocaleString()} total
          </span>
          <div className="flex gap-2">
            <PageLink href={linkFor({ page: page - 1 })} disabled={page <= 1}>
              ← Prev
            </PageLink>
            <PageLink href={linkFor({ page: page + 1 })} disabled={page >= pageCount}>
              Next →
            </PageLink>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <p className="font-display text-2xl font-bold text-snow">{value}</p>
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}

function PageLink({
  href,
  disabled,
  children,
}: {
  href: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className="cursor-not-allowed rounded-full border border-line px-4 py-1.5 text-muted/40">
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      className="rounded-full border border-line px-4 py-1.5 text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
    >
      {children}
    </Link>
  );
}
