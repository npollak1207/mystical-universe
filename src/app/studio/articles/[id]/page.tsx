import { notFound } from "next/navigation";
import { getCategories, getTitles, getCollections, getAllTags, getStaffProfiles } from "@/lib/queries";
import { requireRole } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ArticleEditor } from "@/components/article-editor";
import { RevisionHistory } from "@/components/studio/revision-history";
import type { Article, ArticleRevision } from "@/lib/database.types";

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireRole("author");
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  // RLS lets owners/admins read their own drafts.
  const [{ data }, { data: assigned }, { data: assignedTags }, { data: revs }, categories, titles, collections, allTags, staff] =
    await Promise.all([
      supabase.from("articles").select("*").eq("id", id).single(),
      supabase.from("article_collections").select("collection_id").eq("article_id", id),
      supabase.from("article_tags").select("tag:tags(name)").eq("article_id", id),
      supabase
        .from("article_revisions")
        .select("*, editor:profiles(display_name)")
        .eq("article_id", id)
        .order("created_at", { ascending: false })
        .limit(20),
      getCategories(),
      getTitles(),
      getCollections(),
      getAllTags(),
      getStaffProfiles(),
    ]);

  if (!data) notFound();
  const article = data as Article;
  const assignedCollectionIds = (assigned ?? []).map(
    (r) => (r as { collection_id: string }).collection_id,
  );
  const tagNames = (assignedTags ?? [])
    .map((r) => {
      const t = (r as unknown as { tag: { name: string } | { name: string }[] | null }).tag;
      return Array.isArray(t) ? t[0]?.name : t?.name;
    })
    .filter((n): n is string => Boolean(n));
  const revisions = (revs ?? []) as (ArticleRevision & { editor?: { display_name: string } | null })[];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">Edit article</h1>
        <div className="flex items-center gap-3 text-sm">
          <a
            href={`/preview/${article.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-bright hover:text-accent-bright"
          >
            Preview ↗
          </a>
          <span className="text-muted">{article.status}</span>
        </div>
      </div>
      <ArticleEditor
        article={article}
        categories={categories}
        titles={titles}
        collections={collections}
        assignedCollectionIds={assignedCollectionIds}
        tags={tagNames}
        allTags={allTags.map((t) => t.name)}
        staff={staff}
        isAdmin={profile.role === "admin"}
        pro
        returnTo="/studio"
      />
      <div className="mt-8">
        <RevisionHistory articleId={article.id} revisions={revisions} />
      </div>
    </div>
  );
}
