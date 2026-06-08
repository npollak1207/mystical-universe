import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile, isStaff } from "@/lib/dal";
import { getCategories, getTitles, getAllTags } from "@/lib/queries";
import { ArticleEditorLazy } from "@/components/article-editor-lazy";

export const metadata: Metadata = { title: "Write" };
export const unstable_instant = false;

export default async function WriteNewPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const profile = await requireProfile();
  const { template: t } = await searchParams;
  const template = t === "review" || t === "list" ? t : undefined;
  const [categories, titles, tags] = await Promise.all([getCategories(), getTitles(), getAllTags()]);
  const pro = isStaff(profile.role);

  const tabs: { key: string; label: string; href: string }[] = [
    { key: "standard", label: "Blank", href: "/write/new" },
    { key: "review", label: "Review", href: "/write/new?template=review" },
    { key: "list", label: "Ranked list", href: "/write/new?template=list" },
  ];
  const active = template ?? "standard";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-2 font-display text-2xl font-bold text-snow">Write something</h1>
      <p className="mb-4 text-sm text-muted">
        Share a full review, a ranked list, or a long-form take — it posts to your profile and the feed.
      </p>

      <div className="mb-6 flex gap-1 rounded-full border border-line p-1 text-sm">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`rounded-full px-3 py-1.5 font-medium transition ${
              active === tab.key ? "bg-accent/10 text-accent-bright" : "text-muted hover:text-accent-bright"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <ArticleEditorLazy
        // Remount when the template changes so its initial body/kind apply.
        key={active}
        article={null}
        categories={categories}
        titles={titles}
        allTags={tags.map((t) => t.name)}
        pro={pro}
        isAdmin={profile.role === "admin"}
        template={template}
      />
    </div>
  );
}
