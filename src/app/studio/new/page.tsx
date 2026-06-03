import { getCategories, getTitles, getCollections, getAllTags, getStaffProfiles } from "@/lib/queries";
import { requireRole } from "@/lib/dal";
import { ArticleEditor } from "@/components/article-editor";

export default async function NewArticlePage() {
  const profile = await requireRole("author");
  const [categories, titles, collections, tags, staff] = await Promise.all([
    getCategories(),
    getTitles(),
    getCollections(),
    getAllTags(),
    getStaffProfiles(),
  ]);

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold text-snow">New article</h1>
      <ArticleEditor
        article={null}
        categories={categories}
        titles={titles}
        collections={collections}
        allTags={tags.map((t) => t.name)}
        staff={staff}
        isAdmin={profile.role === "admin"}
        pro
        returnTo="/studio"
      />
    </div>
  );
}
