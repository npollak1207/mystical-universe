import type { JSONContent } from "@tiptap/core";

/**
 * The "build menu" catalogue — used by the drag-and-drop palette and the
 * editor's drop handler. Each block is a ProseMirror node (JSON) inserted at the
 * drop position (drag) or cursor (click). Advanced/domain blocks are atomic
 * `rawBlock`s pre-filled with starter markdown; prose blocks are empty
 * structure. `preview` is markdown rendered into a live thumbnail in the
 * palette. Templates insert several blocks at once.
 */

export type BlockGroup = "Text" | "Movies & TV" | "Media" | "Structure";

export type PaletteBlock = {
  key: string;
  title: string;
  icon: string;
  group: BlockGroup;
  content: JSONContent;
  preview: string; // markdown shown as a live preview in the palette
};

const rawBlock = (kind: string, source: string): JSONContent => ({
  type: "rawBlock",
  attrs: { kind, source },
});

const TITLECARD_SAMPLE = ":::titlecard\nname: Dune: Part Two\nrating: 9\nmeta: 2024 · Film\nhref: \n:::";
const TITLECARD_STARTER = ":::titlecard\nname: Movie or show\nposter: \nrating: \nmeta: \nhref: \n:::";
const PROSCONS_STARTER = ":::proscons\n+ A strength\n+ Another strength\n- A weakness\n:::";
const COLUMNS_STARTER = ":::columns\n:::col\nLeft column\n:::col\nRight column\n:::";

// Real editable two-column node (matches the editor's columnBlock>column schema).
const COLUMN_BLOCK_NODE: JSONContent = {
  type: "columnBlock",
  content: [
    { type: "column", content: [{ type: "paragraph" }] },
    { type: "column", content: [{ type: "paragraph" }] },
  ],
};

export const PALETTE_BLOCKS: PaletteBlock[] = [
  // Text
  { key: "h2", title: "Heading", icon: "H2", group: "Text", content: { type: "heading", attrs: { level: 2 } }, preview: "## Heading" },
  { key: "h3", title: "Subheading", icon: "H3", group: "Text", content: { type: "heading", attrs: { level: 3 } }, preview: "### Subheading" },
  { key: "p", title: "Text", icon: "¶", group: "Text", content: { type: "paragraph" }, preview: "A paragraph of body text." },
  { key: "ul", title: "Bullet list", icon: "•", group: "Text", content: { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] }, preview: "- First item\n- Second item" },
  { key: "ol", title: "Numbered", icon: "1.", group: "Text", content: { type: "orderedList", content: [{ type: "listItem", content: [{ type: "paragraph" }] }] }, preview: "1. First item\n2. Second item" },
  { key: "quote", title: "Quote", icon: "❝", group: "Text", content: { type: "blockquote", content: [{ type: "paragraph" }] }, preview: "> A memorable quote." },

  // Movies & TV (domain blocks)
  { key: "titlecard", title: "Title card", icon: "🎬", group: "Movies & TV", content: rawBlock("titlecard", TITLECARD_STARTER), preview: TITLECARD_SAMPLE },
  { key: "rating", title: "Rating", icon: "★", group: "Movies & TV", content: rawBlock("rating", ":::rating 8/10\n:::"), preview: ":::rating 8/10\n:::" },
  { key: "proscons", title: "Pros & cons", icon: "±", group: "Movies & TV", content: rawBlock("proscons", PROSCONS_STARTER), preview: PROSCONS_STARTER },
  { key: "watch", title: "Where to watch", icon: "📺", group: "Movies & TV", content: rawBlock("watch", ":::watch Netflix, Max\n:::"), preview: ":::watch Netflix, Max\n:::" },
  { key: "trailer", title: "Trailer", icon: "▶", group: "Movies & TV", content: rawBlock("embed", ""), preview: "Paste a YouTube/Vimeo URL after dropping." },
  { key: "ranked", title: "Ranked entry", icon: "#", group: "Movies & TV", content: { type: "heading", attrs: { level: 2 } }, preview: "## 1. First pick" },

  // Media
  { key: "image", title: "Image", icon: "🖼", group: "Media", content: rawBlock("image", ""), preview: "Drop, then paste an image URL." },
  { key: "video", title: "Video", icon: "🎞", group: "Media", content: rawBlock("embed", ""), preview: "YouTube / Vimeo embed." },

  // Structure
  { key: "callout", title: "Callout", icon: "✦", group: "Structure", content: rawBlock("callout", ":::note\nSomething worth highlighting.\n:::"), preview: ":::tip\nSomething worth highlighting.\n:::" },
  { key: "columns", title: "Columns", icon: "▥", group: "Structure", content: COLUMN_BLOCK_NODE, preview: COLUMNS_STARTER },
  { key: "table", title: "Table", icon: "▦", group: "Structure", content: rawBlock("table", "| Column | Column |\n| --- | --- |\n| Cell | Cell |"), preview: "| A | B |\n| --- | --- |\n| 1 | 2 |" },
  { key: "code", title: "Code", icon: "</>", group: "Structure", content: rawBlock("code", "```\ncode\n```"), preview: "```\ncode\n```" },
  { key: "divider", title: "Divider", icon: "—", group: "Structure", content: rawBlock("hr", "---"), preview: "---" },
  { key: "footnote", title: "Footnote", icon: "†", group: "Structure", content: rawBlock("footnote", "[^1]: Your note here."), preview: "Text[^1]\n\n[^1]: A note." },
  { key: "button", title: "Button", icon: "⬢", group: "Structure", content: rawBlock("button", ':::button label="Watch now" href=/watch style=primary\n:::'), preview: ':::button label="Watch now" href=/watch style=primary\n:::' },
  { key: "accordion", title: "Accordion", icon: "▸", group: "Structure", content: rawBlock("accordion", ":::details A question or section\nHidden content goes here.\n:::"), preview: ":::details A question or section\nHidden content goes here.\n:::" },
  { key: "pullquote", title: "Pull-quote", icon: "❞", group: "Structure", content: rawBlock("pullquote", ':::pullquote by="Source"\nA striking line worth pulling out.\n:::'), preview: ':::pullquote by="Source"\nA striking line worth pulling out.\n:::' },
  { key: "spacer", title: "Spacer", icon: "⇕", group: "Structure", content: rawBlock("spacer", ":::spacer size=md\n:::"), preview: "Above\n\n:::spacer size=lg\n:::\n\nBelow" },
  { key: "gallery", title: "Gallery", icon: "▦", group: "Media", content: rawBlock("gallery", ":::gallery\n![](https://)\n![](https://)\n:::"), preview: ":::gallery\n![one](https://i/1.jpg)\n![two](https://i/2.jpg)\n:::" },
  { key: "embed", title: "Embed", icon: "❖", group: "Media", content: rawBlock("embed", ":::embed url=\n:::"), preview: "Spotify / CodePen / YouTube / Vimeo URL." },
];

export const PALETTE_MAP: Record<string, PaletteBlock> = Object.fromEntries(
  PALETTE_BLOCKS.map((b) => [b.key, b]),
);

export const BLOCK_GROUPS: BlockGroup[] = ["Text", "Movies & TV", "Media", "Structure"];

/** Pre-built multi-block sections inserted in one click. */
export type Template = { key: string; title: string; hint: string; content: JSONContent[] };

export const TEMPLATES: Template[] = [
  {
    key: "review-intro",
    title: "Review intro",
    hint: "Setup heading + rating",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "The setup" }] },
      { type: "paragraph", content: [{ type: "text", text: "What it’s about — no spoilers." }] },
      rawBlock("rating", ":::rating 8/10\n:::"),
    ],
  },
  {
    key: "verdict",
    title: "Verdict + pros/cons",
    hint: "Heading + pros & cons grid",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "The verdict" }] },
      rawBlock("proscons", PROSCONS_STARTER),
    ],
  },
  {
    key: "two-col",
    title: "Two columns",
    hint: "Side-by-side layout",
    content: [COLUMN_BLOCK_NODE],
  },
  {
    key: "title-feature",
    title: "Title feature",
    hint: "Title card + intro",
    content: [rawBlock("titlecard", TITLECARD_STARTER), { type: "paragraph" }],
  },
];

/** Custom drag MIME so palette drags are distinguishable from text/file drops. */
export const BLOCK_DND_MIME = "application/x-mu-block";
