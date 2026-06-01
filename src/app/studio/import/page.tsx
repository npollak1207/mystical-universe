import { requireRole } from "@/lib/dal";
import { YoutubeImportForm } from "@/components/youtube-import-form";

export default async function ImportPage() {
  await requireRole("author");

  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-ink">Import from YouTube</h1>
      <p className="mt-2 text-ink-700">
        Pull your latest uploads from the channel’s public RSS feed and create draft articles
        (title, description, thumbnail, and an embedded player). No API key needed. Edit and publish
        them from <span className="font-medium text-grape">My articles</span>.
      </p>

      <div className="mt-6 rounded-2xl border border-line bg-haze p-6">
        <YoutubeImportForm />
      </div>
    </div>
  );
}
