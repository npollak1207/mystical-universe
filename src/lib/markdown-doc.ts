/**
 * Bridge between the markdown we STORE and the ProseMirror/Tiptap document the
 * rich editor EDITS. Design goal: prose (paragraphs, headings, lists, quotes,
 * bold/italic/code/links) is true WYSIWYG, while advanced or custom blocks
 * (fenced code, tables, callouts, footnote definitions, embeds, rules, bare
 * images) are kept as atomic `rawBlock` nodes that round-trip VERBATIM — they
 * are never re-serialized through a lossy path, so they can't be corrupted.
 *
 * Both directions are pure functions so the round-trip can be unit-tested.
 */

export type Mark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "code" }
  | { type: "strike" }
  | { type: "underline" }
  | { type: "subscript" }
  | { type: "superscript" }
  | { type: "highlight"; attrs?: { color?: string | null } }
  | { type: "textStyle"; attrs: { color?: string; fontFamily?: string } }
  | { type: "link"; attrs: { href: string; target: string; rel: string } };

/** Parse a `[text]{font= color= bg= u}` token string into marks. */
function bracketMarks(tokenStr: string): Mark[] {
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
  const marks: Mark[] = [];
  if (u) marks.push({ type: "underline" });
  if (bg) marks.push({ type: "highlight", attrs: { color: bg } });
  const ts: { color?: string; fontFamily?: string } = {};
  if (color) ts.color = color;
  if (font) ts.fontFamily = `var(--font-${font})`;
  if (ts.color || ts.fontFamily) marks.push({ type: "textStyle", attrs: ts });
  return marks;
}

export type InlineNode = { type: "text"; text: string; marks?: Mark[] };

export type RawKind =
  | "code"
  | "table"
  | "callout"
  | "footnote"
  | "embed"
  | "hr"
  | "image"
  | "columns"
  | "titlecard"
  | "proscons"
  | "rating"
  | "watch"
  | "button"
  | "accordion"
  | "pullquote"
  | "spacer"
  | "gallery";

export type BlockNode =
  | { type: "heading"; attrs: { level: 2 | 3 }; content: InlineNode[] }
  | { type: "paragraph"; content: InlineNode[] }
  | { type: "blockquote"; content: { type: "paragraph"; content: InlineNode[] }[] }
  | { type: "bulletList"; content: ListItem[] }
  | { type: "orderedList"; content: ListItem[] }
  | { type: "rawBlock"; attrs: { source: string; kind: RawKind } }
  | { type: "columnBlock"; content: ColumnNode[] };

export type ColumnNode = { type: "column"; content: BlockNode[] };

export type ListItem = { type: "listItem"; content: { type: "paragraph"; content: InlineNode[] }[] };

export type Doc = { type: "doc"; content: BlockNode[] };

// ── Inline ────────────────────────────────────────────────────────────────

// Non-global regexes (we rely on .index, not lastIndex). Order is the search
// set; the EARLIEST match in the string wins each step, so precedence between
// overlapping candidates at the same index follows this array.
const INLINE: { re: RegExp; marks: (m: RegExpExecArray) => Mark[]; inner: (m: RegExpExecArray) => string }[] = [
  { re: /`([^`]+)`/, marks: () => [{ type: "code" }], inner: (m) => m[1] },
  { re: /\*\*([^*]+)\*\*/, marks: () => [{ type: "bold" }], inner: (m) => m[1] },
  { re: /\*([^*]+)\*/, marks: () => [{ type: "italic" }], inner: (m) => m[1] },
  { re: /==([^=]+)==/, marks: () => [{ type: "highlight" }], inner: (m) => m[1] },
  { re: /~~([^~]+)~~/, marks: () => [{ type: "strike" }], inner: (m) => m[1] },
  { re: /\^([^^]+)\^/, marks: () => [{ type: "superscript" }], inner: (m) => m[1] },
  { re: /~([^~]+)~/, marks: () => [{ type: "subscript" }], inner: (m) => m[1] },
  { re: /\[([^\]]+)\]\{([^}]*)\}/, marks: (m) => bracketMarks(m[2]), inner: (m) => m[1] },
  {
    re: /\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/,
    marks: (m) => [{ type: "link", attrs: { href: m[2], target: /^https?:/i.test(m[2]) ? "_blank" : "_self", rel: "noopener noreferrer" } }],
    inner: (m) => m[1],
  },
];

/** Parse one line of inline markdown into text nodes with marks. Non-nested:
 *  unmatched delimiters stay literal text, which keeps the round-trip stable. */
export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let rest = text;
  while (rest.length) {
    let best: { index: number; len: number; marks: Mark[]; inner: string } | null = null;
    for (const p of INLINE) {
      const m = p.re.exec(rest);
      if (m && (best === null || m.index < best.index)) {
        best = { index: m.index, len: m[0].length, marks: p.marks(m), inner: p.inner(m) };
      }
    }
    if (!best) {
      nodes.push({ type: "text", text: rest });
      break;
    }
    if (best.index > 0) nodes.push({ type: "text", text: rest.slice(0, best.index) });
    if (best.inner.length) nodes.push({ type: "text", text: best.inner, marks: best.marks });
    rest = rest.slice(best.index + best.len);
  }
  return nodes.filter((n) => n.text.length > 0);
}

/** Serialize inline nodes back to markdown. Wrapping order (inner→outer):
 *  code, italic, bold, link — so multi-mark text re-emits parseable markdown. */
export function serializeInline(nodes: InlineNode[] | undefined): string {
  return (nodes ?? [])
    .map((n) => {
      if (n.type !== "text") return "";
      let t = n.text;
      const marks = n.marks ?? [];
      const has = (k: Mark["type"]) => marks.some((m) => m.type === k);
      if (has("code")) t = "`" + t + "`";
      // Combined bracket attributes (underline / font / color / highlight-color)
      // → one `[text]{…}` wrapper, so multiple styles never nest brackets.
      const ts = marks.find((m) => m.type === "textStyle");
      const hl = marks.find((m) => m.type === "highlight");
      const hlColor = hl && hl.type === "highlight" ? hl.attrs?.color : undefined;
      const tokens: string[] = [];
      if (has("underline")) tokens.push("u");
      if (ts && ts.type === "textStyle" && ts.attrs?.fontFamily) {
        const k = /--font-([\w-]+)/.exec(ts.attrs.fontFamily)?.[1];
        if (k) tokens.push("font=" + k);
      }
      if (ts && ts.type === "textStyle" && ts.attrs?.color) tokens.push("color=" + ts.attrs.color);
      if (hlColor) tokens.push("bg=" + hlColor);
      if (tokens.length) t = "[" + t + "]{" + tokens.join(" ") + "}";
      if (hl && !hlColor) t = "==" + t + "==";
      if (has("superscript")) t = "^" + t + "^";
      if (has("subscript")) t = "~" + t + "~";
      if (has("strike")) t = "~~" + t + "~~";
      if (has("italic")) t = "*" + t + "*";
      if (has("bold")) t = "**" + t + "**";
      const link = marks.find((m) => m.type === "link");
      if (link && link.type === "link") t = "[" + t + "](" + link.attrs.href + ")";
      return t;
    })
    .join("");
}

// ── Block detection (mirrors the renderer in components/markdown.tsx) ───────

const HR = /^(-{3,}|\*{3,}|_{3,})$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)+\|?\s*$/;
const DIRECTIVE_OPEN = /^:::\s*([a-zA-Z][\w-]*)/;
const DIRECTIVE_KIND: Record<string, RawKind> = {
  note: "callout",
  tip: "callout",
  info: "callout",
  warning: "callout",
  danger: "callout",
  columns: "columns",
  titlecard: "titlecard",
  proscons: "proscons",
  rating: "rating",
  watch: "watch",
  figure: "image",
  button: "button",
  details: "accordion",
  accordion: "accordion",
  pullquote: "pullquote",
  spacer: "spacer",
  gallery: "gallery",
  embed: "embed",
};
const FOOTNOTE_DEF = /^\[\^[^\]]+\]:\s+/;
const FENCE = /^```/;
const VIDEO = /^https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/|vimeo\.com\/)\S+$/;
const IMAGE_ONLY = /^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)$/;

function raw(source: string, kind: RawKind): BlockNode {
  return { type: "rawBlock", attrs: { source, kind } };
}

/** Split a :::columns body into per-column line groups on each `:::col` marker. */
function splitByCol(lines: string[]): string[][] {
  const segs: string[][] = [];
  let cur: string[] | null = null;
  for (const l of lines) {
    if (/^:::col\b/.test(l.trim())) {
      cur = [];
      segs.push(cur);
    } else if (cur) {
      cur.push(l);
    } else {
      cur = [l];
      segs.push(cur);
    }
  }
  return segs.length ? segs : [[]];
}

/** markdown → Tiptap doc JSON. */
export function markdownToDoc(markdown: string): Doc {
  const lines = (markdown ?? "").replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();

    // Fenced code → raw (verbatim, including the fences).
    if (FENCE.test(t)) {
      const buf = [line];
      i++;
      while (i < lines.length) {
        buf.push(lines[i]);
        if (/^```\s*$/.test(lines[i].trim())) break;
        i++;
      }
      blocks.push(raw(buf.join("\n"), "code"));
      continue;
    }

    // Columns → real nested columnBlock>column nodes. Depth-aware so nested
    // directives inside a column (e.g. a callout) don't end the block early.
    if (/^:::columns\b/.test(t)) {
      const colLines: string[] = [];
      let depth = 1;
      let j = i + 1;
      for (; j < lines.length; j++) {
        const tj = lines[j].trim();
        if (/^:::col\b/.test(tj)) {
          colLines.push(lines[j]);
          continue;
        }
        if (/^:::[a-zA-Z]/.test(tj)) depth++;
        else if (tj === ":::") {
          depth--;
          if (depth === 0) break;
        }
        colLines.push(lines[j]);
      }
      const columns: ColumnNode[] = splitByCol(colLines).map((seg) => ({
        type: "column",
        content: markdownToDoc(seg.join("\n")).content,
      }));
      blocks.push({
        type: "columnBlock",
        content: columns.length ? columns : [{ type: "column", content: [{ type: "paragraph", content: [] }] }],
      });
      i = j;
      continue;
    }

    // Directive → raw (verbatim, incl. ::: fences). `:::col` only appears
    // inside a :::columns block, which is consumed whole, so skip it here.
    const dirM = DIRECTIVE_OPEN.exec(t);
    if (dirM && dirM[1].toLowerCase() !== "col") {
      const kind = DIRECTIVE_KIND[dirM[1].toLowerCase()] ?? "callout";
      const buf = [line];
      i++;
      while (i < lines.length) {
        buf.push(lines[i]);
        if (lines[i].trim() === ":::") break;
        i++;
      }
      blocks.push(raw(buf.join("\n"), kind));
      continue;
    }

    if (t === "") continue;

    if (HR.test(t)) {
      blocks.push(raw(t, "hr"));
      continue;
    }

    // Table = header row + separator row.
    if (t.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const buf = [line, lines[i + 1]];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
        buf.push(lines[i]);
        i++;
      }
      i--;
      blocks.push(raw(buf.join("\n"), "table"));
      continue;
    }

    if (FOOTNOTE_DEF.test(t)) {
      blocks.push(raw(t, "footnote"));
      continue;
    }
    if (VIDEO.test(t)) {
      blocks.push(raw(t, "embed"));
      continue;
    }
    if (IMAGE_ONLY.test(t)) {
      blocks.push(raw(t, "image"));
      continue;
    }

    if (t.startsWith("### ")) {
      blocks.push({ type: "heading", attrs: { level: 3 }, content: parseInline(t.slice(4)) });
    } else if (t.startsWith("## ")) {
      blocks.push({ type: "heading", attrs: { level: 2 }, content: parseInline(t.slice(3)) });
    } else if (t.startsWith("> ")) {
      // Accumulate consecutive quote lines into one blockquote.
      const paras = [{ type: "paragraph" as const, content: parseInline(t.slice(2)) }];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith("> ")) {
        i++;
        paras.push({ type: "paragraph", content: parseInline(lines[i].trim().slice(2)) });
      }
      blocks.push({ type: "blockquote", content: paras });
    } else if (/^[-*]\s+/.test(t)) {
      const items: ListItem[] = [{ type: "listItem", content: [{ type: "paragraph", content: parseInline(t.replace(/^[-*]\s+/, "")) }] }];
      while (i + 1 < lines.length && /^[-*]\s+/.test(lines[i + 1].trim())) {
        i++;
        items.push({ type: "listItem", content: [{ type: "paragraph", content: parseInline(lines[i].trim().replace(/^[-*]\s+/, "")) }] });
      }
      blocks.push({ type: "bulletList", content: items });
    } else if (/^\d+\.\s+/.test(t)) {
      const items: ListItem[] = [{ type: "listItem", content: [{ type: "paragraph", content: parseInline(t.replace(/^\d+\.\s+/, "")) }] }];
      while (i + 1 < lines.length && /^\d+\.\s+/.test(lines[i + 1].trim())) {
        i++;
        items.push({ type: "listItem", content: [{ type: "paragraph", content: parseInline(lines[i].trim().replace(/^\d+\.\s+/, "")) }] });
      }
      blocks.push({ type: "orderedList", content: items });
    } else {
      blocks.push({ type: "paragraph", content: parseInline(t) });
    }
  }

  if (blocks.length === 0) blocks.push({ type: "paragraph", content: [] });
  return { type: "doc", content: blocks };
}

/** Tiptap doc JSON → markdown. */
export function docToMarkdown(doc: Doc | { type: string; content?: unknown[] } | null | undefined): string {
  const content = (doc && "content" in doc ? (doc.content as BlockNode[]) : undefined) ?? [];
  const out: string[] = [];
  for (const node of content) {
    switch (node.type) {
      case "heading":
        out.push((node.attrs.level === 3 ? "### " : "## ") + serializeInline(node.content));
        break;
      case "paragraph": {
        const s = serializeInline(node.content);
        if (s.trim() !== "") out.push(s);
        break;
      }
      case "blockquote":
        out.push((node.content ?? []).map((p) => "> " + serializeInline(p.content)).join("\n"));
        break;
      case "bulletList":
        out.push((node.content ?? []).map((li) => "- " + serializeInline(li.content?.[0]?.content)).join("\n"));
        break;
      case "orderedList":
        out.push((node.content ?? []).map((li, n) => `${n + 1}. ` + serializeInline(li.content?.[0]?.content)).join("\n"));
        break;
      case "rawBlock":
        out.push(node.attrs.source);
        break;
      case "columnBlock": {
        const cols = (node.content ?? []).map((col) => docToMarkdown({ type: "doc", content: col.content }));
        out.push(":::columns\n" + cols.map((c) => ":::col\n" + c).join("\n") + "\n:::");
        break;
      }
      default:
        break;
    }
  }
  return out.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
