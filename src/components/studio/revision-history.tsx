"use client";

import { useState } from "react";
import { format } from "date-fns";
import { restoreRevision } from "@/lib/actions/articles";
import { diffLines, diffStats } from "@/lib/text-diff";
import type { ArticleRevision } from "@/lib/database.types";

/**
 * Timeline of saved revisions with one-click restore and an inline diff —
 * expanding a revision shows what its body changed versus the previous
 * (older) snapshot. Rendered outside the editor <form> so restore forms
 * don't nest.
 */
export function RevisionHistory({
  articleId,
  revisions,
}: {
  articleId: string;
  revisions: (ArticleRevision & { editor?: { display_name: string } | null })[];
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="font-display font-semibold text-snow">History</h2>
      {revisions.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No saved revisions yet.</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {revisions.map((r, i) => {
            // The older neighbor (list is newest-first) is what this revision
            // changed relative to. The oldest revision has nothing to diff.
            const prev = revisions[i + 1];
            const open = openId === r.id;
            return (
              <li key={r.id} className="rounded-lg border border-line bg-panel2">
                <div className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-snow">{r.title}</p>
                    <p className="text-xs text-muted">
                      {format(new Date(r.created_at), "MMM d, HH:mm")}
                      {r.editor?.display_name ? ` · ${r.editor.display_name}` : ""}
                      {i === 0 ? " · latest" : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {prev && (
                      <button
                        type="button"
                        onClick={() => setOpenId(open ? null : r.id)}
                        className="text-muted hover:text-accent-bright"
                      >
                        {open ? "Hide" : "Changes"}
                      </button>
                    )}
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
                        <button type="submit" className="text-accent-bright hover:text-accent-bright">
                          Restore
                        </button>
                      </form>
                    )}
                  </div>
                </div>
                {open && prev && <RevisionDiff oldBody={prev.body} newBody={r.body} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function RevisionDiff({ oldBody, newBody }: { oldBody: string; newBody: string }) {
  const lines = diffLines(oldBody, newBody);
  const { added, removed } = diffStats(lines);
  // Show only changed lines plus light context so big bodies stay readable.
  const shown = lines.filter((l) => l.type !== "same");

  return (
    <div className="border-t border-line px-3 py-2">
      <p className="mb-1.5 text-xs text-muted">
        <span className="text-emerald-400">+{added}</span> · <span className="text-rose-400">−{removed}</span>
        {added === 0 && removed === 0 ? " — no body changes (title/metadata only)" : ""}
      </p>
      {shown.length > 0 && (
        <pre className="max-h-64 overflow-auto rounded-lg bg-panel p-2 font-mono text-xs leading-relaxed">
          {shown.map((l, idx) => (
            <div
              key={idx}
              className={
                l.type === "add"
                  ? "bg-emerald-500/10 text-emerald-300"
                  : "bg-rose-500/10 text-rose-300"
              }
            >
              <span className="select-none opacity-60">{l.type === "add" ? "+ " : "− "}</span>
              {l.text || " "}
            </div>
          ))}
        </pre>
      )}
    </div>
  );
}
