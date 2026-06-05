import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { getCollections, getCategories, getAllTags, getTitles, getStaffProfiles } from "@/lib/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  saveCollection,
  deleteCollection,
  setCollectionOverride,
  clearCollectionOverride,
  pinArticleBySlug,
} from "@/lib/actions/entities";
import { DeleteButton } from "@/components/delete-button";
import { StudioSearch } from "@/components/studio/studio-search";
import { CollectionCoverField } from "@/components/studio/collection-cover-field";
import { CollectionRulesField } from "@/components/studio/collection-rules-field";
import type { Collection } from "@/lib/database.types";

type MemberRow = { id: string; title: string; slug: string; pinned: boolean };
type ExclusionRow = { id: string; title: string; slug: string };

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
  const [allCollections, categories, tags, titles, authors] = await Promise.all([
    getCollections(),
    getCategories(),
    getAllTags(),
    getTitles(),
    getStaffProfiles(),
  ]);
  const editing = id ? allCollections.find((c) => c.id === id) ?? null : null;

  // Tally articles per collection.
  const supabase = await createSupabaseServerClient();
  const { data: linkRows } = await supabase.from("article_collections").select("collection_id");
  const counts = new Map<string, number>();
  for (const r of (linkRows ?? []) as { collection_id: string }[]) {
    counts.set(r.collection_id, (counts.get(r.collection_id) ?? 0) + 1);
  }

  // When editing, load current members + overrides for the pin/exclude panel.
  let members: MemberRow[] = [];
  let exclusions: ExclusionRow[] = [];
  if (editing) {
    const [{ data: memRows }, { data: ovrRows }] = await Promise.all([
      supabase
        .from("article_collections")
        .select("position, article:articles(id, title, slug)")
        .eq("collection_id", editing.id)
        .order("position", { ascending: true }),
      supabase.from("collection_overrides").select("article_id, mode").eq("collection_id", editing.id),
    ]);
    const ovr = new Map(
      ((ovrRows ?? []) as { article_id: string; mode: string }[]).map((r) => [r.article_id, r.mode]),
    );
    members = ((memRows ?? []) as unknown as { article: { id: string; title: string; slug: string } | null }[])
      .map((r) => r.article)
      .filter((a): a is { id: string; title: string; slug: string } => Boolean(a))
      .map((a) => ({ ...a, pinned: ovr.get(a.id) === "include" }));

    const exIds = ((ovrRows ?? []) as { article_id: string; mode: string }[])
      .filter((r) => r.mode === "exclude")
      .map((r) => r.article_id);
    if (exIds.length) {
      const { data: exRows } = await supabase.from("articles").select("id, title, slug").in("id", exIds);
      exclusions = (exRows ?? []) as ExclusionRow[];
    }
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
            <label className={label} htmlFor="sortOrder">Shelf order</label>
            <input id="sortOrder" name="sortOrder" type="number" defaultValue={editing?.sort_order ?? 0} className={input} />
          </div>
          <div>
            <label className={label} htmlFor="sortMode">Order articles by</label>
            <select id="sortMode" name="sortMode" defaultValue={editing?.sort_mode ?? "newest"} className={input}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="top_score">Highest review score</option>
              <option value="most_viewed">Most viewed</option>
              <option value="title_az">Title A–Z</option>
            </select>
          </div>
          <div>
            <label className={label} htmlFor="maxItems">Max articles (optional)</label>
            <input id="maxItems" name="maxItems" type="number" min="1" defaultValue={editing?.max_items ?? ""} placeholder="Unlimited" className={input} />
          </div>
          <CollectionCoverField defaultUrl={editing?.cover_image_url ?? ""} />
          <CollectionRulesField
            defaultRules={editing?.rules ?? null}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            tags={tags.map((t) => ({ id: t.id, name: t.name }))}
            titles={titles.map((t) => ({ id: t.id, name: t.name }))}
            authors={authors.map((a) => ({ id: a.id, name: a.display_name }))}
          />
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

      {editing && <CollectionOverrides collectionId={editing.id} members={members} exclusions={exclusions} />}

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

function CollectionOverrides({
  collectionId,
  members,
  exclusions,
}: {
  collectionId: string;
  members: MemberRow[];
  exclusions: ExclusionRow[];
}) {
  const pill =
    "rounded-full border border-line px-2.5 py-1 text-xs font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright";
  return (
    <div className="mt-4 space-y-4 rounded-2xl border border-line bg-panel p-5">
      <div>
        <p className="font-display font-semibold text-snow">Members &amp; overrides</p>
        <p className="mt-1 text-xs text-muted">
          The list below is the live, auto-sorted result. Pin an article to force it in, or exclude one
          to force it out — overrides win over the rules.
        </p>
      </div>

      {/* Pin by slug */}
      <form action={pinArticleBySlug} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="collectionId" value={collectionId} />
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-muted" htmlFor="pinSlug">
            Pin an article by slug
          </label>
          <input
            id="pinSlug"
            name="slug"
            placeholder="article-slug"
            className="w-full rounded-xl border border-line bg-panel2 px-3 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
        </div>
        <button type="submit" className="btn-neon px-4 py-2 text-sm">Pin</button>
      </form>

      {/* Current members */}
      <div>
        <p className="mb-2 text-sm font-medium text-[#cdcdd4]">Currently in this collection ({members.length})</p>
        {members.length === 0 ? (
          <p className="text-sm text-muted/80">Nothing yet — add a rule or pin an article.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="truncate text-sm text-snow">
                  {m.title}
                  {m.pinned && <span className="ml-2 text-xs text-accent-bright">pinned</span>}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  {m.pinned && (
                    <form action={clearCollectionOverride}>
                      <input type="hidden" name="collectionId" value={collectionId} />
                      <input type="hidden" name="articleId" value={m.id} />
                      <button type="submit" className={pill}>Unpin</button>
                    </form>
                  )}
                  <form action={setCollectionOverride}>
                    <input type="hidden" name="collectionId" value={collectionId} />
                    <input type="hidden" name="articleId" value={m.id} />
                    <input type="hidden" name="mode" value="exclude" />
                    <button type="submit" className={pill}>Exclude</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Exclusions */}
      {exclusions.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-[#cdcdd4]">Excluded ({exclusions.length})</p>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {exclusions.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="truncate text-sm text-muted">{e.title}</span>
                <form action={clearCollectionOverride}>
                  <input type="hidden" name="collectionId" value={collectionId} />
                  <input type="hidden" name="articleId" value={e.id} />
                  <button type="submit" className={pill}>Remove exclusion</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}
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
