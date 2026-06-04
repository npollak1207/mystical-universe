/**
 * Minimal, dependency-free markdown renderer for article bodies.
 *
 * Article bodies are authored by staff (authors/admins), but we still escape
 * all HTML first and only re-introduce a known set of tags, so a stray `<script>`
 * in pasted content can't execute.
 *
 * Block types: headings, blockquotes, bullet/numbered lists, fenced code
 * blocks, GFM tables, horizontal rules, callout admonitions (`:::note`), and
 * bare YouTube/Vimeo URLs (→ responsive embeds).
 * Inline: `**bold**`, `*italic*`, `` `code` ``, `[link](url)`, `![img](url)`,
 * `||spoiler||`, and `[^id]` footnote references.
 *
 * Extras: `## headings` get stable ids (for the table of contents + jump links),
 * and `||spoiler||` hides text until the reader reveals it.
 */

import { FONT_KEYS } from "@/lib/article-fonts";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const COLOR_OK = (c: string) => /^#[0-9a-fA-F]{3,8}$/.test(c) || /^[a-zA-Z]{3,20}$/.test(c);

/** Render the combined `[text]{font= color= bg= u}` inline attribute wrapper. */
function bracketAttrs(inner: string, tokenStr: string): string {
  let color = "";
  let font = "";
  let bg = "";
  let u = false;
  for (const tk of tokenStr.trim().split(/\s+/)) {
    if (tk === "u") u = true;
    else if (tk.startsWith("color=")) color = tk.slice(6);
    else if (tk.startsWith("font=")) font = tk.slice(5);
    else if (tk.startsWith("bg=")) bg = tk.slice(3);
  }
  let out = inner;
  const styles: string[] = [];
  if (color && COLOR_OK(color)) styles.push(`color:${color}`);
  if (font && FONT_KEYS.has(font)) styles.push(`font-family:var(--font-${font})`);
  if (styles.length) out = `<span style="${styles.join(";")}">${out}</span>`;
  if (bg) out = COLOR_OK(bg) ? `<mark style="background:${bg}">${out}</mark>` : `<mark>${out}</mark>`;
  if (u) out = `<u>${out}</u>`;
  return out;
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

/**
 * Per-render state. Footnotes are numbered in order of first reference and
 * collected into a list appended after the body. Kept on a context object
 * (not module state) so concurrent server renders never cross-contaminate.
 */
type RenderCtx = {
  footnotes: Map<string, string>; // id → definition markdown
  order: string[]; // ids in first-reference order
};

function inline(text: string, ctx?: RenderCtx): string {
  let html = escapeHtml(text)
    .replace(/\|\|([^|]+)\|\|/g, '<span class="spoiler" tabindex="0">$1</span>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/==([^=]+)==/g, "<mark>$1</mark>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/\^([^^]+)\^/g, "<sup>$1</sup>")
    .replace(/~([^~]+)~/g, "<sub>$1</sub>")
    // Controlled `[text]{tokens}` attribute syntax (values validated, no raw
    // HTML): `font=key` `color=val` `bg=val` `u`. Combined into one wrapper so
    // multiple inline styles never need nested brackets.
    .replace(/\[([^\]]+)\]\{([^}]*)\}/g, (_m, inner: string, tokenStr: string) => bracketAttrs(inner, tokenStr))
    // Images (must run before links — same bracket syntax with a leading `!`).
    .replace(
      /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g,
      '<img src="$2" alt="$1" loading="lazy" />',
    )
    // Links: absolute (http/https) open in a new tab; relative internal links
    // (starting with "/") navigate in place.
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_full, label: string, href: string) =>
      /^https?:/i.test(href)
        ? `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : `<a href="${href}">${label}</a>`,
    );

  // Footnote references: [^id] → superscript link. Only references with a
  // matching definition are linkified; orphans render as plain text.
  if (ctx) {
    html = html.replace(/\[\^([^\]]+)\]/g, (whole, rawId: string) => {
      const id = rawId.trim();
      if (!ctx.footnotes.has(id)) return whole;
      if (!ctx.order.includes(id)) ctx.order.push(id);
      const n = ctx.order.indexOf(id) + 1;
      const safe = headingId(id);
      return `<sup class="footnote-ref" id="fnref-${safe}"><a href="#fn-${safe}">${n}</a></sup>`;
    });
  }
  return html;
}

/** Extract the `##` / `###` headings for a table of contents. */
export function tableOfContents(markdown: string): { id: string; text: string; level: 2 | 3 }[] {
  const out: { id: string; text: string; level: 2 | 3 }[] = [];
  const seen = new Map<string, number>();
  let inCode = false;
  for (const raw of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line.startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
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

const HR = /^(-{3,}|\*{3,}|_{3,})$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)+\|?\s*$/;
// Any `:::name …` opens a fenced directive block (callouts + builder blocks).
const DIRECTIVE_OPEN = /^:::\s*([a-zA-Z][\w-]*)\s*(.*)$/;
const CALLOUT_TYPES = new Set(["note", "tip", "info", "warning", "danger"]);
const CALLOUT_TITLES: Record<string, string> = {
  note: "Note",
  tip: "Tip",
  info: "Info",
  warning: "Warning",
  danger: "Caution",
};

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

/** Parse `key: value` lines (used by the title-card directive). */
function parseKV(lines: string[]): Record<string, string> {
  const kv: Record<string, string> = {};
  for (const l of lines) {
    const m = /^([a-zA-Z][\w-]*)\s*:\s*(.*)$/.exec(l.trim());
    if (m) kv[m[1].toLowerCase()] = m[2].trim();
  }
  return kv;
}

/** Split a :::columns body into columns on each `:::col` marker. */
function splitColumns(lines: string[]): string[][] {
  const cols: string[][] = [];
  let cur: string[] | null = null;
  for (const l of lines) {
    if (/^:::col\b/.test(l.trim())) {
      cur = [];
      cols.push(cur);
    } else if (cur) {
      cur.push(l);
    } else {
      cur = [l];
      cols.push(cur);
    }
  }
  return cols.length ? cols : [lines];
}

/** Parse a directive arg string into positional text + `key=value` options. */
function parseDirectiveArgs(arg: string): { text: string; opts: Record<string, string> } {
  const opts: Record<string, string> = {};
  const words: string[] = [];
  const re = /([a-zA-Z][\w-]*)=("[^"]*"|\S+)|("[^"]*"|\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(arg))) {
    if (m[1]) opts[m[1].toLowerCase()] = (m[2] ?? "").replace(/^"|"$/g, "");
    else if (m[3]) words.push(m[3].replace(/^"|"$/g, ""));
  }
  return { text: words.join(" "), opts };
}

const alignClass = (opts: Record<string, string>) => (opts.align ? ` md-align-${opts.align}` : "");

function renderDirective(type: string, arg: string, lines: string[], ctx?: RenderCtx): string {
  const { text, opts } = parseDirectiveArgs(arg);

  if (CALLOUT_TYPES.has(type)) {
    const title = text || CALLOUT_TITLES[type] || "Note";
    const icon = opts.icon ? `${escapeHtml(opts.icon)} ` : "";
    return (
      `<aside class="callout callout-${type}${alignClass(opts)}">` +
      `<p class="callout-title">${icon}${inline(title, ctx)}</p>` +
      toHtml(lines.join("\n"), ctx) +
      `</aside>`
    );
  }
  if (type === "columns") {
    const cols = splitColumns(lines);
    const ratio = (opts.ratio ?? "").split(/[-:]/).map(Number).filter((n) => n > 0);
    const valign = opts.valign === "center" ? "center" : opts.valign === "bottom" ? "flex-end" : "stretch";
    const inner = cols
      .map((c, i) => {
        const flex = ratio[i] ? ` style="flex:${ratio[i]} 1 0"` : "";
        return `<div class="md-column"${flex}>${toHtml(c.join("\n"), ctx)}</div>`;
      })
      .join("");
    return `<div class="md-columns${alignClass(opts)}" style="align-items:${valign}">${inner}</div>`;
  }
  if (type === "titlecard") {
    const kv = parseKV(lines);
    const name = kv.name || text || "Untitled";
    const art = kv.poster
      ? `<img class="md-titlecard-art" src="${escapeAttr(kv.poster)}" alt="" loading="lazy" />`
      : `<div class="md-titlecard-art md-titlecard-noart"></div>`;
    const meta = kv.meta ? `<p class="md-titlecard-meta">${escapeHtml(kv.meta)}</p>` : "";
    const rating = kv.rating ? `<span class="md-titlecard-rating">★ ${escapeHtml(kv.rating)}</span>` : "";
    const body = `<div class="md-titlecard-body"><p class="md-titlecard-name">${escapeHtml(name)}</p>${meta}${rating}</div>`;
    const cls = `md-titlecard${alignClass(opts)}`;
    return kv.href
      ? `<a class="${cls}" href="${escapeAttr(kv.href)}">${art}${body}</a>`
      : `<div class="${cls}">${art}${body}</div>`;
  }
  if (type === "proscons") {
    const pros = lines.filter((l) => /^\+\s/.test(l.trim())).map((l) => l.trim().slice(2));
    const cons = lines.filter((l) => /^-\s/.test(l.trim())).map((l) => l.trim().slice(2));
    const list = (items: string[], cls: string, mark: string) =>
      items.length ? `<ul class="${cls}">${items.map((x) => `<li>${mark} ${inline(x, ctx)}</li>`).join("")}</ul>` : "";
    return `<div class="md-proscons${alignClass(opts)}">${list(pros, "md-pros", "＋")}${list(cons, "md-cons", "－")}</div>`;
  }
  if (type === "rating") {
    const m = /([\d.]+)/.exec(text);
    const score = m ? m[1] : text;
    const max = opts.max || "10";
    if (opts.style === "stars") {
      const maxN = Math.max(1, Math.round(Number(max) || 5));
      const filled = Math.round(Number(score) || 0);
      const stars = "★".repeat(Math.min(filled, maxN)) + "☆".repeat(Math.max(0, maxN - filled));
      return `<div class="md-rating md-rating-stars${alignClass(opts)}">${stars}</div>`;
    }
    return `<div class="md-rating${alignClass(opts)}"><span class="md-rating-score">${escapeHtml(score)}</span><span class="md-rating-max">/${escapeHtml(max)}</span></div>`;
  }
  if (type === "watch") {
    return `<p class="md-watch${alignClass(opts)}"><span class="md-watch-label">Where to watch</span> ${inline(text, ctx)}</p>`;
  }
  if (type === "figure") {
    const imgLine = lines.find((l) => /!\[[^\]]*\]\(/.test(l));
    const caption = lines
      .filter((l) => l.trim() && l !== imgLine)
      .join(" ")
      .trim();
    const img = imgLine ? inline(imgLine.trim(), ctx) : "";
    const cls = [
      "md-figure",
      opts.size ? `md-size-${opts.size}` : "",
      opts.align ? `md-align-${opts.align}` : "",
      opts.rounded ? "md-rounded" : "",
      opts.border ? "md-bordered" : "",
    ]
      .filter(Boolean)
      .join(" ");
    return `<figure class="${cls}">${img}${caption ? `<figcaption>${inline(caption, ctx)}</figcaption>` : ""}</figure>`;
  }
  if (type === "button") {
    const label = opts.label || text || "Button";
    const href = opts.href || "#";
    const safeHref = /^(https?:\/\/|\/)/.test(href) ? href : "#";
    const style = opts.style === "ghost" ? "ghost" : "primary";
    const ext = /^https?:/i.test(safeHref) ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a class="md-button md-button-${style}${alignClass(opts)}" href="${escapeAttr(safeHref)}"${ext}>${escapeHtml(label)}</a>`;
  }
  if (type === "spacer") {
    const size = ["sm", "md", "lg", "xl"].includes(opts.size) ? opts.size : "md";
    return `<div class="md-spacer md-spacer-${size}" aria-hidden="true"></div>`;
  }
  if (type === "pullquote") {
    const cite = opts.by || opts.attribution ? `<cite>— ${escapeHtml(opts.by || opts.attribution)}</cite>` : "";
    return `<blockquote class="md-pullquote${alignClass(opts)}">${toHtml(lines.join("\n"), ctx)}${cite}</blockquote>`;
  }
  if (type === "details" || type === "accordion") {
    const summary = text || "Details";
    const open = opts.open ? " open" : "";
    return `<details class="md-details"${open}><summary>${inline(summary, ctx)}</summary>${toHtml(lines.join("\n"), ctx)}</details>`;
  }
  if (type === "gallery") {
    const imgs = lines
      .filter((l) => /!\[[^\]]*\]\(/.test(l))
      .map((l) => inline(l.trim(), ctx))
      .join("");
    return `<div class="md-gallery">${imgs}</div>`;
  }
  if (type === "embed") {
    const url = opts.url || text;
    const frame = (src: string) =>
      `<div class="md-embed"><iframe src="${escapeAttr(src)}" loading="lazy" allow="encrypted-media; clipboard-write" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" title="Embedded content"></iframe></div>`;
    let m: RegExpExecArray | null;
    if ((m = /open\.spotify\.com\/(track|album|playlist|episode|show)\/([\w]+)/.exec(url)))
      return frame(`https://open.spotify.com/embed/${m[1]}/${m[2]}`);
    if (/^https:\/\/codepen\.io\/[\w-]+\/pen\/[\w-]+/.test(url))
      return frame(url.replace("/pen/", "/embed/"));
    const video = videoEmbed(url);
    if (video) return video;
    if (/^https:\/\//.test(url)) return frame(url);
    return `<p class="md-watch">${inline(text, ctx)}</p>`;
  }
  // Unknown directive — render its body in a neutral callout so nothing is lost.
  return `<aside class="callout"><p class="callout-title">${escapeHtml(type)}</p>${toHtml(lines.join("\n"), ctx)}</aside>`;
}

/** Split "| a | b |" into trimmed cell strings (tolerates missing edge pipes). */
function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function alignFor(spec: string): string {
  const s = spec.trim();
  const left = s.startsWith(":");
  const right = s.endsWith(":");
  if (left && right) return ' style="text-align:center"';
  if (right) return ' style="text-align:right"';
  if (left) return ' style="text-align:left"';
  return "";
}

function toHtml(markdown: string, ctx?: RenderCtx): string {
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

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trimEnd();
    const trimmed = line.trim();

    // Fenced code block — accumulate verbatim until the closing fence.
    const fence = /^```\s*([\w-]*)\s*$/.exec(trimmed);
    if (fence) {
      closeList();
      const lang = fence[1];
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        buf.push(lines[i]);
        i++;
      }
      const cls = lang ? ` class="language-${lang}"` : "";
      out.push(`<pre><code${cls}>${escapeHtml(buf.join("\n"))}</code></pre>`);
      continue;
    }

    // Fenced directive — :::name … ::: (callouts, columns, title cards, etc.).
    const directive = DIRECTIVE_OPEN.exec(trimmed);
    if (directive && directive[1].toLowerCase() !== "col") {
      closeList();
      const type = directive[1].toLowerCase();
      const arg = directive[2].trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ":::") {
        buf.push(lines[i]);
        i++;
      }
      out.push(renderDirective(type, arg, buf, ctx));
      continue;
    }

    if (trimmed === "") {
      closeList();
      continue;
    }

    // Horizontal rule.
    if (HR.test(trimmed)) {
      closeList();
      out.push("<hr />");
      continue;
    }

    // GFM table — current row + a separator line on the next row.
    if (trimmed.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      closeList();
      const header = tableCells(trimmed);
      const aligns = tableCells(lines[i + 1]).map(alignFor);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        rows.push(tableCells(lines[i]));
        i++;
      }
      i--; // step back; the for-loop will advance past the last consumed row
      const thead =
        "<thead><tr>" +
        header.map((c, j) => `<th${aligns[j] ?? ""}>${inline(c, ctx)}</th>`).join("") +
        "</tr></thead>";
      const tbody =
        "<tbody>" +
        rows
          .map(
            (r) =>
              "<tr>" +
              header
                .map((_, j) => `<td${aligns[j] ?? ""}>${inline(r[j] ?? "", ctx)}</td>`)
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody>";
      out.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    if (trimmed.startsWith("### ")) {
      closeList();
      const text = trimmed.slice(4);
      out.push(`<h3 id="${idFor(text)}">${inline(text, ctx)}</h3>`);
    } else if (trimmed.startsWith("## ")) {
      closeList();
      const text = trimmed.slice(3);
      out.push(`<h2 id="${idFor(text)}">${inline(text, ctx)}</h2>`);
    } else if (trimmed.startsWith("> ")) {
      closeList();
      out.push(`<blockquote>${inline(trimmed.slice(2), ctx)}</blockquote>`);
    } else if (/^[-*]\s+/.test(trimmed)) {
      if (listType !== "ul") {
        closeList();
        out.push("<ul>");
        listType = "ul";
      }
      out.push(`<li>${inline(trimmed.replace(/^[-*]\s+/, ""), ctx)}</li>`);
    } else if (/^\d+\.\s+/.test(trimmed)) {
      if (listType !== "ol") {
        closeList();
        out.push("<ol>");
        listType = "ol";
      }
      out.push(`<li>${inline(trimmed.replace(/^\d+\.\s+/, ""), ctx)}</li>`);
    } else {
      closeList();
      out.push(videoEmbed(trimmed) ?? `<p>${inline(trimmed, ctx)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}

/** Pull `[^id]: text` definition lines out of the body, into a context map. */
function extractFootnotes(markdown: string): { body: string; ctx: RenderCtx } {
  const ctx: RenderCtx = { footnotes: new Map(), order: [] };
  const kept: string[] = [];
  for (const raw of markdown.replace(/\r\n/g, "\n").split("\n")) {
    const m = /^\[\^([^\]]+)\]:\s+(.*)$/.exec(raw.trim());
    if (m) {
      ctx.footnotes.set(m[1].trim(), m[2].trim());
      continue; // definitions are rendered at the end, not inline
    }
    kept.push(raw);
  }
  return { body: kept.join("\n"), ctx };
}

/** Render the collected footnotes (in reference order) as an ordered list. */
function renderFootnotes(ctx: RenderCtx): string {
  if (ctx.order.length === 0) return "";
  const items = ctx.order
    .map((id) => {
      const safe = headingId(id);
      const text = inline(ctx.footnotes.get(id) ?? "", ctx);
      return `<li id="fn-${safe}">${text} <a href="#fnref-${safe}" class="footnote-back" aria-label="Back to content">↩</a></li>`;
    })
    .join("");
  return `<section class="footnotes" aria-label="Footnotes"><hr /><ol>${items}</ol></section>`;
}

/** Pure markdown→HTML, exported for the editor's live preview. */
export function markdownToHtml(markdown: string): string {
  const { body, ctx } = extractFootnotes(markdown);
  return toHtml(body, ctx) + renderFootnotes(ctx);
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
      dangerouslySetInnerHTML={{ __html: markdownToHtml(content) }}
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
