import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { getUserLists } from "@/lib/social";
import { createList } from "@/lib/actions/lists";

export const metadata: Metadata = { title: "Your lists" };
export const unstable_instant = false;

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

export default async function ListsPage() {
  const profile = await requireProfile();
  const lists = await getUserLists(profile.id);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold text-snow">Your lists</h1>
      <p className="mt-2 text-sm text-muted">
        Curate the movies &amp; shows you love — &ldquo;Best of 2026&rdquo;, &ldquo;Comfort
        rewatches&rdquo;, whatever. Public lists get a shareable page.
      </p>

      <form action={createList} className="mt-6 space-y-3 rounded-2xl border border-line bg-panel p-5">
        <input name="title" required placeholder="List name (e.g. Top 10 sci-fi)" className={input} />
        <textarea name="description" rows={2} placeholder="Optional description" className={input} />
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
            <input type="checkbox" name="isPublic" value="true" defaultChecked className="h-4 w-4 accent-grape" />
            Public
          </label>
          <button type="submit" className="btn-neon px-5 py-2.5 text-sm">Create list</button>
        </div>
      </form>

      {lists.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No lists yet. Create one above.</p>
      ) : (
        <ul className="mt-8 space-y-2">
          {lists.map((l) => (
            <li key={l.id}>
              <Link
                href={`/list/${l.id}`}
                className="flex items-center justify-between rounded-xl border border-line bg-panel p-4 transition hover:border-accent/40"
              >
                <span>
                  <span className="font-display font-semibold text-snow">{l.title}</span>
                  {!l.is_public && <span className="ml-2 text-xs text-muted">· private</span>}
                </span>
                <span className="text-sm text-muted">{l.count} title{l.count === 1 ? "" : "s"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
