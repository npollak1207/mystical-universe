import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireProfile, isStaff } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCategories, getTitles, getAllTags } from "@/lib/queries";
import { deleteOwnArticle } from "@/lib/actions/articles";
import { ArticleEditorLazy } from "@/components/article-editor-lazy";
import { DeleteButton } from "@/components/delete-button";
import type { Article } from "@/lib/database.types";

export const metadata: Metadata = { title: "Edit" };
export const unstable_instant = false;

export default async function EditOwnArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const [{ data }, { data: assignedTags }, categories, titles, tags] = await Promise.all([
    supabase.from("articles").select("*").eq("id", id).single(),
    supabase.from("article_tags").select("tag:tags(name)").eq("article_id", id),
    getCategories(),
    getTitles(),
    getAllTags(),
  ]);

  if (!data) notFound();
  const article = data as Article;
  // Owners (and admins) only.
  if (article.author_id !== profile.id && profile.role !== "admin") notFound();

  const tagNames = (assignedTags ?? [])
    .map((r) => {
      const t = (r as unknown as { tag: { name: string } | { name: string }[] | null }).tag;
      return Array.isArray(t) ? t[0]?.name : t?.name;
    })
    .filter((n): n is string => Boolean(n));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">Edit</h1>
        <div className="flex items-center gap-3 text-sm">
          <a href={`/preview/${article.id}`} target="_blank" rel="noopener noreferrer" className="text-accent-bright hover:text-accent-bright">
            Preview ↗
          </a>
          <DeleteButton action={deleteOwnArticle} id={article.id} message="Delete this article? This can’t be undone." />
        </div>
      </div>
      <ArticleEditorLazy
        article={article}
        categories={categories}
        titles={titles}
        allTags={tags.map((t) => t.name)}
        tags={tagNames}
        pro={isStaff(profile.role)}
        isAdmin={profile.role === "admin"}
      />
    </div>
  );
}
