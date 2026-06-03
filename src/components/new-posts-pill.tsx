"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/** "↑ N new posts" pill — live-counts new posts and refreshes on tap. */
export function NewPostsPill() {
  const [count, setCount] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel("feed:new-posts")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, () =>
        setCount((c) => c + 1),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  if (count === 0) return null;

  return (
    <div className="sticky top-20 z-20 flex justify-center">
      <button
        type="button"
        onClick={() => {
          router.refresh();
          setCount(0);
        }}
        className="btn-neon rounded-full px-4 py-1.5 text-sm shadow-lg"
      >
        ↑ {count} new post{count === 1 ? "" : "s"}
      </button>
    </div>
  );
}
