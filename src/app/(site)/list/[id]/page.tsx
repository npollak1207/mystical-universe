import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/dal";
import { getListById } from "@/lib/social";
import { deleteList, removeTitleFromList } from "@/lib/actions/lists";
import { DeleteButton } from "@/components/delete-button";
import { ShareButtons } from "@/components/share-buttons";
import { SITE_URL } from "@/lib/site";

export const unstable_instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await getListById(id);
  if (!data) return { title: "List not found" };
  return { title: data.list.title, description: data.list.description ?? undefined };
}

export default async function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, profile] = await Promise.all([getListById(id), getCurrentProfile()]);
  if (!data) notFound();
  const { list, items } = data;
  const isOwner = profile?.id === list.owner_id;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="kicker">List{!list.is_public ? " · private" : ""}</p>
          <h1 className="page-title mt-1 text-snow">{list.title}</h1>
          {list.description && <p className="mt-2 max-w-2xl text-[#cdcdd4]">{list.description}</p>}
          <p className="mt-2 text-sm text-muted">{items.length} title{items.length === 1 ? "" : "s"}</p>
        </div>
        {isOwner && (
          <DeleteButton action={deleteList} id={list.id} message={`Delete the list “${list.title}”?`} />
        )}
      </div>

      {list.is_public && (
        <div className="mt-4">
          <ShareButtons url={`${SITE_URL}/list/${list.id}`} title={list.title} />
        </div>
      )}

      {items.length === 0 ? (
        <p className="mt-10 text-center text-muted">
          This list is empty.{isOwner ? " Add titles from any movie or show page." : ""}
        </p>
      ) : (
        <ol className="mt-8 grid gap-4 sm:grid-cols-2">
          {items.map((t, i) => (
            <li key={t.id} className="flex gap-3 rounded-2xl border border-line bg-panel p-3">
              <span className="font-display text-xl font-bold tabular-nums text-accent-bright">{i + 1}</span>
              <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-faint">
                {t.poster_url && <Image src={t.poster_url} alt={t.name} fill sizes="64px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/title/${t.slug}`} className="font-medium text-snow hover:text-accent-bright">
                  {t.name}
                </Link>
                {t.note && <p className="mt-1 text-xs text-muted">{t.note}</p>}
                {isOwner && (
                  <form action={removeTitleFromList} className="mt-2">
                    <input type="hidden" name="listId" value={list.id} />
                    <input type="hidden" name="titleId" value={t.id} />
                    <button type="submit" className="text-xs text-muted hover:text-accent-bright">Remove</button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
