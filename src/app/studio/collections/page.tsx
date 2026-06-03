import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { getCollections } from "@/lib/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveCollection, deleteCollection } from "@/lib/actions/entities";
import { DeleteButton } from "@/components/delete-button";
import { StudioSearch } from "@/components/studio/studio-search";
import type { Collection } from "@/lib/database.types";

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

export default async function CollectionsStudio({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; q?: string }>;
}) {
  await requireRole("author");
  const { id, q } = await searchParams;
  const allCollections = await getCollections();
  const editing = id ? allCollections.find((c) => c.id === id) ?? null : null;

  // Tally articles per collection.
  const supabase = await createSupabaseServerClient();
  const { data: linkRows } = await supabase.from("article_collections").select("collection_id");
  const counts = new Map<string, number>();
  for (const r of (linkRows ?? []) as { collection_id: string }[]) {
    counts.set(r.collection_id, (counts.get(r.collection_id) ?? 0) + 1);
  }

  const term = (q ?? "").trim().toLowerCase();
  const collections = term
    ? allCollections.filter((c) => c.name.toLowerCase().includes(term))
    : allCollections;

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold text-snow">Collections</h1>

      <form action={saveCollection} className="space-y-4 rounded-2xl border border-line bg-panel p-5">
        <p className="font-display font-semibold text-snow">
          {editing ? "Edit collection" : "Create a collection"}
        </p>
        {editing && <input type="hidden" name="id" value={editing.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="name">Name</label>
            <input id="name" name="name" required defaultValue={editing?.name ?? ""} className={input} />
          </div>
          <div>
            <label className={label} htmlFor="sortOrder">Sort order</label>
            <input id="sortOrder" name="sortOrder" type="number" defaultValue={editing?.sort_order ?? 0} className={input} />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="coverImageUrl">Cover image URL</label>
            <input id="coverImageUrl" name="coverImageUrl" type="url" defaultValue={editing?.cover_image_url ?? ""} placeholder="https://…" className={input} />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="description">Description</label>
          <textarea id="description" name="description" rows={3} defaultValue={editing?.description ?? ""} className={input} />
        </div>
        <div className="flex gap-3">
          <button type="submit" className="btn-neon px-5 py-2.5 text-sm">
            {editing ? "Save changes" : "Create collection"}
          </button>
          {editing && (
            <Link href="/studio/collections" className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
              Cancel
            </Link>
          )}
        </div>
      </form>

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="font-display font-semibold text-snow">All collections</h2>
        <StudioSearch placeholder="Search collections…" />
      </div>
      <CollectionList
        collections={collections}
        counts={counts}
        empty={term ? "No matches." : "No collections yet. Create one above."}
      />
    </div>
  );
}

function CollectionList({
  collections,
  counts,
  empty,
}: {
  collections: Collection[];
  counts: Map<string, number>;
  empty: string;
}) {
  if (collections.length === 0) {
    return <p className="mt-4 text-sm text-muted">{empty}</p>;
  }
  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-panel text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3">Order</th>
            <th className="px-4 py-3 text-right">Articles</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {collections.map((c) => (
            <tr key={c.id} className="hover:bg-panel">
              <td className="px-4 py-3">
                <Link href={`/collection/${c.slug}`} className="font-medium text-snow hover:text-accent-bright">{c.name}</Link>
              </td>
              <td className="px-4 py-3 text-muted">{c.sort_order}</td>
              <td className="px-4 py-3 text-right tabular-nums text-muted">{counts.get(c.id) ?? 0}</td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-3">
                  <Link href={`/studio/collections?id=${c.id}`} className="text-accent-bright hover:text-accent-bright">Edit</Link>
                  <DeleteButton action={deleteCollection} id={c.id} message={`Delete "${c.name}"?`} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
