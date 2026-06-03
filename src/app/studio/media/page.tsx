import { requireRole } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MediaLibrary, type MediaItem } from "@/components/studio/media-library";

const MEDIA_PREFIX = "articles";

export default async function MediaStudio() {
  await requireRole("author");
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase.storage.from("media").list(MEDIA_PREFIX, {
    limit: 200,
    sortBy: { column: "created_at", order: "desc" },
  });

  const items: MediaItem[] = (data ?? [])
    // `list` can include a placeholder row for the folder itself — skip it.
    .filter((f) => f.name && f.id)
    .map((f) => {
      const path = `${MEDIA_PREFIX}/${f.name}`;
      const { data: pub } = supabase.storage.from("media").getPublicUrl(path);
      const size = (f.metadata as { size?: number } | null)?.size ?? null;
      return { path, name: f.name, url: pub.publicUrl, size };
    });

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-snow">Media library</h1>
        <span className="text-sm text-muted">{items.length} file{items.length === 1 ? "" : "s"}</span>
      </div>
      <p className="mt-2 text-sm text-muted">
        Everything uploaded from the article editor. Copy a URL to reuse an image, or delete
        orphaned uploads to keep storage tidy.
      </p>
      <div className="mt-6">
        <MediaLibrary items={items} />
      </div>
    </div>
  );
}
