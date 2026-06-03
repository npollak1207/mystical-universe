"use client";

import { useState } from "react";

/**
 * Chip-style tag editor. Renders a hidden `tags` input (comma-joined) for the
 * surrounding form; suggestions come from the existing tag list.
 */
export function TagInput({
  initial,
  suggestions,
  onChange,
}: {
  initial: string[];
  suggestions: string[];
  onChange?: () => void;
}) {
  const [tags, setTags] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");

  function add(name: string) {
    const t = name.trim().replace(/,/g, "");
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) {
      setTags([...tags, t]);
      onChange?.();
    }
    setDraft("");
  }
  function remove(t: string) {
    setTags(tags.filter((x) => x !== t));
    onChange?.();
  }

  return (
    <div>
      <input type="hidden" name="tags" value={tags.join(",")} />
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel2 p-2 focus-within:border-accent">
        {tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-sm text-accent-bright">
            {t}
            <button
              type="button"
              onClick={() => remove(t)}
              aria-label={`Remove ${t}`}
              className="text-accent-bright/70 hover:text-accent-bright"
            >
              ×
            </button>
          </span>
        ))}
        <input
          list="tag-suggestions"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && tags.length) {
              remove(tags[tags.length - 1]);
            }
          }}
          onBlur={() => draft && add(draft)}
          placeholder={tags.length ? "" : "Add tags…"}
          className="min-w-[8rem] flex-1 bg-transparent px-1 py-1 text-sm text-snow placeholder:text-muted/60 focus:outline-none"
        />
      </div>
      <datalist id="tag-suggestions">
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
