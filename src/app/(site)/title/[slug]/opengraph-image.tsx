import { renderOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og";
import { getTitleBySlug } from "@/lib/queries";
import { SITE_NAME } from "@/lib/site";

export const alt = SITE_NAME;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const KIND: Record<string, string> = { movie: "Movie", tv: "TV series", other: "Title" };

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const title = await getTitleBySlug(slug);
  if (!title) {
    return renderOgImage({ title: SITE_NAME, eyebrow: "Title" });
  }
  const year = title.release_date ? new Date(title.release_date).getFullYear() : null;
  return renderOgImage({
    title: title.name,
    eyebrow: `${KIND[title.kind] ?? "Title"}${year && !Number.isNaN(year) ? ` · ${year}` : ""}`,
  });
}
