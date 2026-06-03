import { renderOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og";
import { getListById } from "@/lib/social";
import { SITE_NAME } from "@/lib/site";

export const alt = SITE_NAME;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getListById(id);
  if (!data || !data.list.is_public) {
    return renderOgImage({ title: SITE_NAME, eyebrow: "List" });
  }
  return renderOgImage({
    title: data.list.title,
    eyebrow: `List · ${data.items.length} title${data.items.length === 1 ? "" : "s"}`,
  });
}
