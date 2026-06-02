import { getCategories, getTitles, getCollections } from "@/lib/queries";
import { requireRole } from "@/lib/dal";
import { ArticleEditor } from "@/components/article-editor";

export default async function NewArticlePage() {
  await requireRole("author");
  const [categories, titles, collections] = await Promise.all([
    getCategories(),
    getTitles(),
    getCollections(),
  ]);

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold text-snow">New article</h1>
      <ArticleEditor article={null} categories={categories} titles={titles} collections={collections} />
    </div>
  );
}
