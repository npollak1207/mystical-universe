/**
 * Minimal, dependency-free markdown renderer for article bodies.
 *
 * Article bodies are authored by staff (authors/admins), but we still escape
 * all HTML first and only re-introduce a known set of tags, so a stray `<script>`
 * in pasted content can't execute.
 *
 * Extras: `## headings` get stable ids (for the table of contents + jump links),
 * and `||spoiler||` hides text until the reader reveals it.
 */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** URL-safe id derived from heading text (used for TOC anchors). */
export function headingId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 80) || "section"
  );
}

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\|\|([^|]+)\|\|/g, '<span class="spoiler" tabindex="0">$1</span>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    // Images (must run before links — same bracket syntax with a leading `!`).
    .replace(
      /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g,
      '<img src="$2" alt="$1" loading="lazy" />',
    )
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
    );
}

/** Extract the `##` / `###` headings for a table of contents. */
export function tableOfContents(markdown: string): { id: string; text: string; level: 2 | 3 }[] {
  const out: { id: string; text: string; level: 2 | 3 }[] = [];
  const seen = new Map<string, number>();
  for (const raw of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const m = /^(##|###)\s+(.*)$/.exec(line);
    if (!m) continue;
    const text = m[2].trim();
    let id = headingId(text);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n > 0) id = `${id}-${n}`;
    out.push({ id, text, level: m[1] === "##" ? 2 : 3 });
  }
  return out;
}

/** A line that is just a YouTube/Vimeo URL → responsive embed. */
function videoEmbed(line: string): string | null {
  let m: RegExpExecArray | null;
  let src: string | null = null;
  if ((m = /^https?:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]{6,})/.exec(line))) src = `https://www.youtube.com/embed/${m[1]}`;
  else if ((m = /^https?:\/\/youtu\.be\/([\w-]{6,})/.exec(line))) src = `https://www.youtube.com/embed/${m[1]}`;
  else if ((m = /^https?:\/\/(?:www\.)?youtube\.com\/embed\/([\w-]{6,})/.exec(line))) src = `https://www.youtube.com/embed/${m[1]}`;
  else if ((m = /^https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/.exec(line))) src = `https://player.vimeo.com/video/${m[1]}`;
  if (!src) return null;
  return (
    `<div style="position:relative;padding-bottom:56.25%;height:0;margin:1.5rem 0;border-radius:12px;overflow:hidden;border:1px solid var(--color-line)">` +
    `<iframe src="${src}" style="position:absolute;inset:0;width:100%;height:100%" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy" title="Embedded video"></iframe></div>`
  );
}

function toHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let listType: "ul" | "ol" | null = null;
  const seen = new Map<string, number>();

  const idFor = (text: string) => {
    const id = headingId(text);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return n > 0 ? `${id}-${n}` : id;
  };

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();

    if (line === "") {
      closeList();
      continue;
    }
    if (line.startsWith("### ")) {
      closeList();
      const text = line.slice(4);
      out.push(`<h3 id="${idFor(text)}">${inline(text)}</h3>`);
    } else if (line.startsWith("## ")) {
      closeList();
      const text = line.slice(3);
      out.push(`<h2 id="${idFor(text)}">${inline(text)}</h2>`);
    } else if (line.startsWith("> ")) {
      closeList();
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (listType !== "ul") {
        closeList();
        out.push("<ul>");
        listType = "ul";
      }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (listType !== "ol") {
        closeList();
        out.push("<ol>");
        listType = "ol";
      }
      out.push(`<li>${inline(line.replace(/^\d+\.\s+/, ""))}</li>`);
    } else {
      closeList();
      out.push(videoEmbed(line) ?? `<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}

/** Pure markdown→HTML, exported for the editor's live preview. */
export function markdownToHtml(markdown: string): string {
  return toHtml(markdown);
}

export function Markdown({
  content,
  numbered = false,
  dropcap = false,
}: {
  content: string;
  numbered?: boolean;
  dropcap?: boolean;
}) {
  return (
    <div
      className={`prose-article max-w-none${numbered ? " prose-list" : ""}${dropcap ? " dropcap" : ""}`}
      dangerouslySetInnerHTML={{ __html: toHtml(content) }}
    />
  );
}

export function TableOfContents({ content }: { content: string }) {
  const items = tableOfContents(content);
  if (items.length < 3) return null;
  return (
    <nav className="my-6 rounded-2xl border border-line bg-panel p-5" aria-label="Table of contents">
      <p className="kicker mb-2">In this article</p>
      <ol className="space-y-1.5">
        {items.map((it) => (
          <li key={it.id} className={it.level === 3 ? "ml-4" : ""}>
            <a
              href={`#${it.id}`}
              className="text-sm font-medium text-[#cdcdd4] transition hover:text-accent-bright"
            >
              {it.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
