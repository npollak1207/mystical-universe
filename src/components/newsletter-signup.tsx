"use client";

import { useActionState } from "react";
import { subscribe, type NewsletterState } from "@/lib/actions/newsletter";

export function NewsletterSignup() {
  const [state, action, pending] = useActionState<NewsletterState, FormData>(subscribe, undefined);

  if (state?.ok) {
    return (
      <p className="text-sm font-medium text-accent-bright">
        You&apos;re in! Watch your inbox for new drops. 🎬
      </p>
    );
  }

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-2">
      <label htmlFor="newsletter-email" className="text-sm font-semibold text-snow">
        Get the latest stories in your inbox
      </label>
      <div className="flex gap-2">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          placeholder="you@example.com"
          className="min-w-0 flex-1 rounded-full border border-line bg-panel2 px-4 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        <button type="submit" disabled={pending} className="btn-neon shrink-0 px-4 py-2 text-sm">
          {pending ? "…" : "Subscribe"}
        </button>
      </div>
      {state?.error && <p className="text-xs text-accent-bright">{state.error}</p>}
    </form>
  );
}
