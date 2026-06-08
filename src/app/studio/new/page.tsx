import { getCategories, getTitles, getAllTags, getStaffProfiles } from "@/lib/queries";
import { requireRole } from "@/lib/dal";
import { ArticleEditorLazy } from "@/components/article-editor-lazy";

export default async function NewArticlePage() {
  const profile = await requireRole("author");
  const [categories, titles, tags, staff] = await Promise.all([
    getCategories(),
    getTitles(),
    getAllTags(),
    getStaffProfiles(),
  ]);

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold text-snow">New article</h1>
      <ArticleEditorLazy
        article={null}
        categories={categories}
        titles={titles}
        allTags={tags.map((t) => t.name)}
        staff={staff}
        isAdmin={profile.role === "admin"}
        pro
        returnTo="/studio"
      />
    </div>
  );
}
