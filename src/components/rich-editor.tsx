"use client";

import { useEffect, useRef } from "react";
import { markdownToHtml } from "@/components/markdown";

/**
 * A pragmatic WYSIWYG body editor. The contenteditable surface is initialised
 * once from markdown and serialized back to markdown on edit, so storage stays
 * markdown (the article renderer is unchanged) while the writer sees formatted
 * text. For advanced blocks (tables, code, embeds, spoilers) writers can flip
 * to the Markdown tab — this handles the common prose case.
 */

function inlineMd(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  const inner = Array.from(node.childNodes).map(inlineMd).join("");
  switch (node.tagName) {
    case "STRONG":
    case "B":
      return inner.trim() ? `**${inner}**` : inner;
    case "EM":
    case "I":
      return inner.trim() ? `*${inner}*` : inner;
    case "CODE":
      return `\`${inner}\``;
    case "A": {
      const href = node.getAttribute("href") || "";
      return href ? `[${inner}](${href})` : inner;
    }
    case "BR":
      return "\n";
    default:
      return inner;
  }
}

function serializeBlock(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").trim();
  if (!(node instanceof HTMLElement)) return "";
  switch (node.tagName) {
    case "H1":
    case "H2":
      return `## ${inlineMd(node).trim()}`;
    case "H3":
    case "H4":
      return `### ${inlineMd(node).trim()}`;
    case "BLOCKQUOTE":
      return inlineMd(node)
        .trim()
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n");
    case "UL":
      return Array.from(node.children).map((li) => `- ${inlineMd(li).trim()}`).join("\n");
    case "OL":
      return Array.from(node.children).map((li, i) => `${i + 1}. ${inlineMd(li).trim()}`).join("\n");
    default:
      return inlineMd(node).trim();
  }
}

function serialize(root: HTMLElement): string {
  return Array.from(root.childNodes)
    .map(serializeBlock)
    .filter((b) => b.length > 0)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const btn = "rounded-md px-2 py-1 text-sm font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright";

export function RichEditor({ value, onChange }: { value: string; onChange: (markdown: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  // Initialise once from markdown (don't re-write on every keystroke → no caret jumps).
  useEffect(() => {
    if (ref.current) ref.current.innerHTML = markdownToHtml(value) || "<p><br/></p>";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function emit() {
    if (ref.current) onChange(serialize(ref.current));
  }

  function cmd(command: string, arg?: string) {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  }

  function link() {
    const url = window.prompt("Link URL:");
    if (url) cmd("createLink", url);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-0.5 rounded-t-xl border border-b-0 border-line bg-panel px-2 py-1.5">
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("bold")}><strong>B</strong></button>
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("italic")}><em>I</em></button>
        <span className="mx-1 h-4 w-px bg-line" />
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("formatBlock", "h2")}>H2</button>
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("formatBlock", "h3")}>H3</button>
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("formatBlock", "blockquote")}>❝</button>
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("insertUnorderedList")}>• List</button>
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("formatBlock", "p")}>¶</button>
        <span className="mx-1 h-4 w-px bg-line" />
        <button type="button" className={btn} onMouseDown={(e) => e.preventDefault()} onClick={link}>Link</button>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        role="textbox"
        aria-multiline="true"
        className="prose-article min-h-[18rem] max-w-none rounded-b-xl border border-line bg-panel2 p-4 focus:border-accent focus:outline-none"
      />
    </div>
  );
}
