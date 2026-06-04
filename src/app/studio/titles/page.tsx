import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { getTitles } from "@/lib/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveTitle, deleteTitle } from "@/lib/actions/entities";
import { DeleteButton } from "@/components/delete-button";
import { StudioSearch } from "@/components/studio/studio-search";
import { StudioTmdbImport } from "@/components/studio/tmdb-import";
import { tmdbEnabled } from "@/lib/tmdb";
import type { TitleEntity } from "@/lib/database.types";

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

export default async function TitlesStudio({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; q?: string }>;
}) {
  await requireRole("author");
  const { id, q } = await searchParams;
  const allTitles = await getTitles();
  const editing = id ? allTitles.find((t) => t.id === id) ?? null : null;

  // Tally how many (visible) articles link to each title.
  const supabase = await createSupabaseServerClient();
  const { data: linkRows } = await supabase
    .from("articles")
    .select("title_id")
    .not("title_id", "is", null)
    .is("deleted_at", null);
  const counts = new Map<string, number>();
  for (const r of (linkRows ?? []) as { title_id: string }[]) {
    counts.set(r.title_id, (counts.get(r.title_id) ?? 0) + 1);
  }

  const term = (q ?? "").trim().toLowerCase();
  const titles = term ? allTitles.filter((t) => t.name.toLowerCase().includes(term)) : allTitles;

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold text-snow">Movies &amp; shows</h1>

      {tmdbEnabled() && !editing && (
        <div className="mb-6">
          <StudioTmdbImport />
        </div>
      )}

      <form action={saveTitle} className="space-y-4 rounded-2xl border border-line bg-panel p-5">
        <p className="font-display font-semibold text-snow">{editing ? "Edit title" : "Add a title"}</p>
        {editing && <input type="hidden" name="id" value={editing.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="name">Name</label>
            <input id="name" name="name" required defaultValue={editing?.name ?? ""} className={input} />
          </div>
          <div>
            <label className={label} htmlFor="kind">Kind</label>
            <select id="kind" name="kind" defaultValue={editing?.kind ?? "movie"} className={input}>
              <option value="movie">Movie</option>
              <option value="tv">TV series</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className={label} htmlFor="releaseDate">Release date</label>
            <input id="releaseDate" name="releaseDate" type="date" defaultValue={editing?.release_date ?? ""} className={input} />
          </div>
          <div>
            <label className={label} htmlFor="whereToWatch">Where to watch</label>
            <input id="whereToWatch" name="whereToWatch" defaultValue={editing?.where_to_watch ?? ""} placeholder="Netflix, Max…" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="posterUrl">Poster URL</label>
            <input id="posterUrl" name="posterUrl" type="url" defaultValue={editing?.poster_url ?? ""} placeholder="https://…" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="trailerYoutubeId">Trailer YouTube ID</label>
            <input id="trailerYoutubeId" name="trailerYoutubeId" defaultValue={editing?.trailer_youtube_id ?? ""} placeholder="dQw4w9WgXcQ" className={input} />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="synopsis">Synopsis</label>
          <textarea id="synopsis" name="synopsis" rows={3} defaultValue={editing?.synopsis ?? ""} className={input} />
        </div>
        <div className="flex gap-3">
          <button type="submit" className="btn-neon px-5 py-2.5 text-sm">
            {editing ? "Save changes" : "Add title"}
          </button>
          {editing && (
            <Link href="/studio/titles" className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
              Cancel
            </Link>
          )}
        </div>
      </form>

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="font-display font-semibold text-snow">All titles</h2>
        <StudioSearch placeholder="Search titles…" />
      </div>
      <TitleList titles={titles} counts={counts} empty={term ? "No matches." : "No titles yet. Add one above."} />
    </div>
  );
}

function TitleList({
  titles,
  counts,
  empty,
}: {
  titles: TitleEntity[];
  counts: Map<string, number>;
  empty: string;
}) {
  if (titles.length === 0) {
    return <p className="mt-4 text-sm text-muted">{empty}</p>;
  }
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-panel text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3">Kind</th>
            <th className="px-4 py-3 text-right">Articles</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {titles.map((t) => (
            <tr key={t.id} className="hover:bg-panel">
              <td className="px-4 py-3">
                <Link href={`/title/${t.slug}`} className="font-medium text-snow hover:text-accent-bright">{t.name}</Link>
              </td>
              <td className="px-4 py-3 text-muted">{t.kind}</td>
              <td className="px-4 py-3 text-right tabular-nums text-muted">{counts.get(t.id) ?? 0}</td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-3">
                  <Link href={`/studio/titles?id=${t.id}`} className="text-accent-bright hover:text-accent-bright">Edit</Link>
                  <DeleteButton action={deleteTitle} id={t.id} message={`Delete "${t.name}"?`} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
