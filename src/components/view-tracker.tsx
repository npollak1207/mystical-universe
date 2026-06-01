"use client";

import { useEffect } from "react";
import { incrementView } from "@/lib/actions/views";

/** Records one view per mount. Renders nothing. */
export function ViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    incrementView(slug).catch(() => {});
  }, [slug]);
  return null;
}
