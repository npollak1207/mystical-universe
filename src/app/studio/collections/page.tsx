import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { getCollections } from "@/lib/queries";
import { saveCollection, deleteCollection } from "@/lib/actions/entities";
import { DeleteButton } from "@/components/delete-button";
import type { Collection } from "@/lib/database.types";

const input =
  "w-full rounded-xl border border-line bg-white px-4 py-2.5 text-ink placeholder:text-ink-400/60 focus:border-grape focus:outline-none";
const label = "mb-1 block text-sm font-medium text-ink-700";

export default async function CollectionsStudio({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await requireRole("author");
  const { id } = await searchParams;
  const collections = await getCollections();
  const editing = id ? collections.find((c) => c.id === id) ?? null : null;

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-bold text-ink">Collections</h1>

      <form action={saveCollection} className="space-y-4 rounded-2xl border border-line bg-haze p-5">
        <p className="font-display font-semibold text-ink">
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
            <Link href="/studio/collections" className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-ink-700 hover:border-grape/50 hover:text-grape">
              Cancel
            </Link>
          )}
        </div>
      </form>

      <CollectionList collections={collections} />
    </div>
  );
}

function CollectionList({ collections }: { collections: Collection[] }) {
  if (collections.length === 0) {
    return <p className="mt-8 text-sm text-ink-400">No collections yet. Create one above.</p>;
  }
  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-haze text-xs uppercase tracking-wider text-ink-400">
          <tr>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3">Order</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {collections.map((c) => (
            <tr key={c.id} className="hover:bg-haze">
              <td className="px-4 py-3">
                <Link href={`/collection/${c.slug}`} className="font-medium text-ink hover:text-grape">{c.name}</Link>
              </td>
              <td className="px-4 py-3 text-ink-400">{c.sort_order}</td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-3">
                  <Link href={`/studio/collections?id=${c.id}`} className="text-grape hover:text-magenta">Edit</Link>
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
