"use client";

import { useEffect, useState } from "react";
import { PostComposerLazy } from "@/components/post-composer-lazy";
import { Pen } from "@/components/icons";

/** Floating compose button → modal with the post composer, available anywhere. */
export function ComposeFab({ titles }: { titles: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Compose a post"
        className="btn-neon fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full shadow-xl"
      >
        <Pen className="h-5 w-5" />
      </button>

      {open && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-night/70 p-4 pt-20 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div className="w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex justify-end">
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-full bg-panel2 px-3 py-1 text-sm text-muted hover:text-snow">
                ✕
              </button>
            </div>
            <PostComposerLazy titles={titles} onPosted={() => setOpen(false)} autoFocus placeholder="Share something with the community…" />
          </div>
        </div>
      )}
    </>
  );
}
