"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  deleteArticle,
  restoreArticle,
  purgeArticle,
  bulkArticleAction,
} from "@/lib/actions/articles";
import { DeleteButton } from "@/components/delete-button";
import { Reply } from "@/components/icons";
import type { Article } from "@/lib/database.types";

const KIND_LABEL: Record<string, string> = { standard: "Article", review: "Review", list: "List" };

type Row = Pick<
  Article,
  | "id"
  | "slug"
  | "title"
  | "kind"
  | "status"
  | "source"
  | "view_count"
  | "comment_count"
  | "updated_at"
  | "scheduled_at"
>;

function statusBadge(a: Row) {
  if (a.status === "published")
    return <Badge className="bg-accent/15 text-accent-bright">published</Badge>;
  if (a.scheduled_at)
    return (
      <Badge className="bg-gold/15 text-gold">
        scheduled · {format(new Date(a.scheduled_at), "MMM d, HH:mm")}
      </Badge>
    );
  return <Badge className="bg-faint text-muted">draft</Badge>;
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs ${className}`}>{children}</span>;
}

export function ArticleTable({
  articles,
  trash = false,
  returnTo,
}: {
  articles: Row[];
  trash?: boolean;
  returnTo: string;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const allOnPage = articles.length > 0 && articles.every((a) => selected.has(a.id));
  function toggleAll() {
    setSelected(allOnPage ? new Set() : new Set(articles.map((a) => a.id)));
  }

  const ids = [...selected];

  return (
    <div>
      {/* Bulk action bar — a standalone form (checkboxes are plain UI state). */}
      {ids.length > 0 && (
        <form
          action={bulkArticleAction}
          className="sticky top-2 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-panel2 px-4 py-2.5 text-sm shadow-lg"
        >
          {ids.map((id) => (
            <input key={id} type="hidden" name="ids" value={id} />
          ))}
          <input type="hidden" name="returnTo" value={returnTo} />
          <span className="font-medium text-snow">{ids.length} selected</span>
          <span className="mx-1 h-4 w-px bg-line" />
          {trash ? (
            <>
              <BulkBtn op="restore">Restore</BulkBtn>
              <BulkBtn op="purge" danger confirmMsg={`Permanently delete ${ids.length} article(s)?`}>
                Delete forever
              </BulkBtn>
            </>
          ) : (
            <>
              <BulkBtn op="publish">Publish</BulkBtn>
              <BulkBtn op="draft">Unpublish</BulkBtn>
              <BulkBtn op="trash">Trash</BulkBtn>
            </>
          )}
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="ml-auto text-muted hover:text-accent-bright"
          >
            Clear
          </button>
        </form>
      )}

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-line sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={allOnPage}
                  onChange={toggleAll}
                  aria-label="Select all"
                  className="h-4 w-4 accent-grape"
                />
              </th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Views</th>
              <th className="px-4 py-3 text-right">Replies</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {articles.map((a) => (
              <tr key={a.id} className={selected.has(a.id) ? "bg-accent/5" : "hover:bg-panel"}>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={selected.has(a.id)}
                    onChange={() => toggle(a.id)}
                    aria-label={`Select ${a.title}`}
                    className="h-4 w-4 accent-grape"
                  />
                </td>
                <td className="px-4 py-3">
                  <span className="font-medium text-snow">{a.title}</span>
                  {a.source === "youtube" && (
                    <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] uppercase text-accent-bright">
                      YT
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted">{KIND_LABEL[a.kind] ?? "Article"}</td>
                <td className="px-4 py-3">{statusBadge(a)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-muted">
                  {(a.view_count ?? 0).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-muted">{a.comment_count ?? 0}</td>
                <td className="px-4 py-3 text-muted">{format(new Date(a.updated_at), "MMM d, yyyy")}</td>
                <td className="px-4 py-3">
                  <RowActions a={a} trash={trash} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-3 sm:hidden">
        {articles.map((a) => (
          <li
            key={a.id}
            className={`rounded-2xl border p-4 ${selected.has(a.id) ? "border-accent/50 bg-accent/5" : "border-line bg-panel"}`}
          >
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={selected.has(a.id)}
                onChange={() => toggle(a.id)}
                aria-label={`Select ${a.title}`}
                className="mt-1 h-4 w-4 flex-none accent-grape"
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-snow">
                  {a.title}
                  {a.source === "youtube" && (
                    <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] uppercase text-accent-bright">
                      YT
                    </span>
                  )}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {statusBadge(a)}
                  <span>{KIND_LABEL[a.kind] ?? "Article"}</span>
                  <span>· {(a.view_count ?? 0).toLocaleString()} views</span>
                  <span className="inline-flex items-center gap-1">· {a.comment_count ?? 0} <Reply className="h-3.5 w-3.5" /></span>
                </div>
                <div className="mt-3 flex items-center gap-4 text-sm">
                  <RowActions a={a} trash={trash} />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowActions({ a, trash }: { a: Row; trash: boolean }) {
  if (trash) {
    return (
      <div className="flex items-center justify-end gap-3">
        <form action={restoreArticle}>
          <input type="hidden" name="id" value={a.id} />
          <button type="submit" className="text-accent-bright hover:text-accent-bright">
            Restore
          </button>
        </form>
        <DeleteButton
          action={purgeArticle}
          id={a.id}
          message={`Permanently delete “${a.title}”? This can’t be undone.`}
          label="Delete forever"
        />
      </div>
    );
  }
  return (
    <div className="flex items-center justify-end gap-3">
      {a.status === "published" ? (
        <Link href={`/article/${a.slug}`} className="text-muted hover:text-accent-bright">
          View
        </Link>
      ) : (
        <Link href={`/preview/${a.id}`} className="text-muted hover:text-accent-bright">
          Preview
        </Link>
      )}
      <Link href={`/studio/articles/${a.id}`} className="text-accent-bright hover:text-accent-bright">
        Edit
      </Link>
      <DeleteButton action={deleteArticle} id={a.id} message={`Move “${a.title}” to trash?`} label="Trash" />
    </div>
  );
}

function BulkBtn({
  op,
  children,
  danger,
  confirmMsg,
}: {
  op: string;
  children: React.ReactNode;
  danger?: boolean;
  confirmMsg?: string;
}) {
  return (
    <button
      type="submit"
      name="op"
      value={op}
      onClick={(e) => {
        if (confirmMsg && !window.confirm(confirmMsg)) e.preventDefault();
      }}
      className={`rounded-full px-3 py-1 font-medium transition ${
        danger
          ? "text-gold hover:bg-gold/10"
          : "text-[#cdcdd4] hover:bg-accent/10 hover:text-accent-bright"
      }`}
    >
      {children}
    </button>
  );
}
