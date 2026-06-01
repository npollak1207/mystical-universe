import { notFound } from "next/navigation";
import { getCategories, getTitles, getCollections } from "@/lib/queries";
import { requireRole } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ArticleEditor } from "@/components/article-editor";
import type { Article } from "@/lib/database.types";

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("author");
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  // RLS lets owners/admins read their own drafts.
  const [{ data }, { data: assigned }, categories, titles, collections] = await Promise.all([
    supabase.from("articles").select("*").eq("id", id).single(),
    supabase.from("article_collections").select("collection_id").eq("article_id", id),
    getCategories(),
    getTitles(),
    getCollections(),
  ]);

  if (!data) notFound();
  const article = data as Article;
  const assignedCollectionIds = (assigned ?? []).map(
    (r) => (r as { collection_id: string }).collection_id,
  );

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-ink">Edit article</h1>
        <span className="text-sm text-ink-400">{article.status}</span>
      </div>
      <ArticleEditor
        article={article}
        categories={categories}
        titles={titles}
        collections={collections}
        assignedCollectionIds={assignedCollectionIds}
      />
    </div>
  );
}
