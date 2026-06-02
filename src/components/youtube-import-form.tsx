"use client";

import { useActionState } from "react";
import { importYoutubeVideos } from "@/lib/actions/articles";

type State = { message?: string; error?: string } | undefined;

export function YoutubeImportForm() {
  const [state, action, pending] = useActionState<State, FormData>(importYoutubeVideos, undefined);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="channelId" className="mb-1 block text-sm font-medium text-[#cdcdd4]">
          YouTube channel ID
        </label>
        <input
          id="channelId"
          name="channelId"
          required
          placeholder="UCxxxxxxxxxxxxxxxxxxxxxx"
          className="w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 font-mono text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        <p className="mt-1 text-xs text-muted">
          Not your @handle — the channel ID starts with “UC”. Find it at{" "}
          <a
            href="https://www.youtube.com/account_advanced"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-bright underline"
          >
            youtube.com/account_advanced
          </a>
          .
        </p>
      </div>

      {state?.error && <p className="text-sm text-accent-bright">{state.error}</p>}
      {state?.message && (
        <p className="rounded-xl border border-accent/30 bg-accent/10 p-3 text-sm text-accent-bright">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="btn-neon px-5 py-2.5 text-sm disabled:opacity-60"
      >
        {pending ? "Importing…" : "Import latest videos as drafts"}
      </button>
    </form>
  );
}
