"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { ArticleEditor } from "@/components/article-editor";

/**
 * Lazy boundary for the (~880-line, Tiptap-heavy) ArticleEditor. The editor is
 * a fully interactive client-only surface, so we skip SSR and defer its bundle
 * until the write/studio routes actually mount it. Server pages import this
 * wrapper instead of the editor directly (`ssr: false` isn't allowed in Server
 * Components with `next/dynamic`).
 */
const ArticleEditorImpl = dynamic(
  () => import("@/components/article-editor").then((m) => m.ArticleEditor),
  {
    ssr: false,
    loading: () => <EditorSkeleton />,
  },
);

function EditorSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-hidden>
      <div className="h-10 w-2/3 rounded-xl bg-panel2" />
      <div className="h-5 w-1/2 rounded-lg bg-panel2" />
      <div className="h-64 rounded-2xl border border-line bg-panel" />
    </div>
  );
}

export function ArticleEditorLazy(props: ComponentProps<typeof ArticleEditor>) {
  return <ArticleEditorImpl {...props} />;
}
