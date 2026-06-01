import { renderOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og";
import { getArticleBySlug } from "@/lib/queries";
import { SITE_NAME } from "@/lib/site";

export const alt = SITE_NAME;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);

  if (!article) {
    return renderOgImage({ title: SITE_NAME, eyebrow: "Article" });
  }

  return renderOgImage({
    title: article.title,
    eyebrow: article.category?.name ?? "Feature",
    accent: article.category?.accent_color || undefined,
  });
}
