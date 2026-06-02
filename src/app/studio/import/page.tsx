import { requireRole } from "@/lib/dal";
import { YoutubeImportForm } from "@/components/youtube-import-form";

export default async function ImportPage() {
  await requireRole("author");

  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-2xl font-bold text-snow">Import from YouTube</h1>
      <p className="mt-2 text-[#cdcdd4]">
        Pull your latest uploads from the channel’s public RSS feed and create draft articles
        (title, description, thumbnail, and an embedded player). No API key needed. Edit and publish
        them from <span className="font-medium text-accent-bright">My articles</span>.
      </p>

      <div className="mt-6 rounded-2xl border border-line bg-panel p-6">
        <YoutubeImportForm />
      </div>
    </div>
  );
}
