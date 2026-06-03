"use client";

import { useState, useTransition } from "react";
import { reportArticle } from "@/lib/actions/safety";

/** Small "Report" control for an article (signed-in, non-author viewers). */
export function ReportArticleButton({ articleId }: { articleId: string }) {
  const [done, setDone] = useState(false);
  const [, startTransition] = useTransition();

  if (done) return <span className="text-xs text-muted">Reported — thanks.</span>;

  function report() {
    const reason = window.prompt("Report this article — what's the issue?", "Inappropriate or spam");
    if (reason === null) return;
    const fd = new FormData();
    fd.set("articleId", articleId);
    fd.set("reason", reason || "Reported");
    startTransition(async () => {
      await reportArticle(fd);
      setDone(true);
    });
  }

  return (
    <button type="button" onClick={report} className="text-xs text-muted transition hover:text-gold">
      Report
    </button>
  );
}
