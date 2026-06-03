"use client";

import { format } from "date-fns";
import { restoreRevision } from "@/lib/actions/articles";
import type { ArticleRevision } from "@/lib/database.types";

/**
 * Read-only timeline of saved revisions with a one-click restore. Rendered
 * outside the editor <form> so its restore forms don't nest.
 */
export function RevisionHistory({
  articleId,
  revisions,
}: {
  articleId: string;
  revisions: (ArticleRevision & { editor?: { display_name: string } | null })[];
}) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="font-display font-semibold text-snow">History</h2>
      {revisions.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No saved revisions yet.</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {revisions.map((r, i) => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel2 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-snow">{r.title}</p>
                <p className="text-xs text-muted">
                  {format(new Date(r.created_at), "MMM d, HH:mm")}
                  {r.editor?.display_name ? ` · ${r.editor.display_name}` : ""}
                  {i === 0 ? " · latest" : ""}
                </p>
              </div>
              {i !== 0 && (
                <form
                  action={restoreRevision}
                  onSubmit={(e) => {
                    if (!window.confirm("Restore this version? Current content is snapshotted first."))
                      e.preventDefault();
                  }}
                >
                  <input type="hidden" name="articleId" value={articleId} />
                  <input type="hidden" name="revisionId" value={r.id} />
                  <button type="submit" className="shrink-0 text-accent-bright hover:text-accent-bright">
                    Restore
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
