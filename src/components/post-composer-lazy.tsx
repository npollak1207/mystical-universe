"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { PostComposer } from "@/components/post-composer";

/**
 * Lazy boundary for the (~680-line) PostComposer. It's a client-only editor
 * (drafts in localStorage, GIF/image pickers, autocomplete), so we skip SSR and
 * defer its bundle until a composer is actually rendered. Server pages import
 * this wrapper instead of the composer directly (`ssr: false` isn't allowed in
 * Server Components with `next/dynamic`).
 */
const PostComposerImpl = dynamic(
  () => import("@/components/post-composer").then((m) => m.PostComposer),
  {
    ssr: false,
    loading: () => <ComposerSkeleton />,
  },
);

function ComposerSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl border border-line bg-panel p-4" aria-hidden>
      <div className="h-24 rounded-xl bg-panel2" />
      <div className="mt-3 flex justify-end">
        <div className="h-9 w-24 rounded-full bg-panel2" />
      </div>
    </div>
  );
}

export function PostComposerLazy(props: ComponentProps<typeof PostComposer>) {
  return <PostComposerImpl {...props} />;
}
