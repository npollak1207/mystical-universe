"use client";

import { useEffect, useState, useRef } from "react";
import { useEditor, EditorContent, ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Highlight } from "@tiptap/extension-highlight";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import { FontFamily } from "@tiptap/extension-font-family";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { DragHandle } from "@tiptap/extension-drag-handle-react";
import { TextSelection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { markdownToDoc, docToMarkdown, type RawKind } from "@/lib/markdown-doc";
import { markdownToHtml } from "@/components/markdown";
import { SlashCommands } from "@/components/editor/slash-commands";
import { ArticleLinkButton } from "@/components/editor/article-link-button";
import { PALETTE_BLOCKS, PALETTE_MAP, BLOCK_GROUPS, TEMPLATES, BLOCK_DND_MIME } from "@/components/editor/blocks";
import { TitleCardEditor, ImageEditor, BlockOptions, ColorMenu, FontMenu } from "@/components/editor/block-editors";
import { uploadImageToMedia } from "@/lib/upload";
import { ImageIcon, Video } from "@/components/icons";

// Block keys whose palette tile shows an SVG icon instead of an emoji glyph.
const TILE_ICON: Record<string, React.ReactNode> = {
  image: <ImageIcon className="h-4 w-4" />,
  video: <Video className="h-4 w-4" />,
};

/**
 * WYSIWYG body editor on Tiptap. Storage stays markdown via the pure bridge in
 * lib/markdown-doc: prose is edited natively; advanced blocks (code, tables,
 * callouts, footnotes, embeds, rules, images) are atomic `rawBlock` nodes that
 * round-trip verbatim. The canvas is chrome-free — formatting comes from the
 * selection bubble menu, blocks from the "/" menu, reordering from the drag
 * handle — so the surface stays calm and Notion-like.
 */

const KIND_LABEL: Record<RawKind, string> = {
  code: "Code block",
  table: "Table",
  callout: "Callout",
  footnote: "Footnote",
  embed: "Embed",
  hr: "Divider",
  image: "Image",
  columns: "Columns",
  titlecard: "Title card",
  proscons: "Pros & cons",
  rating: "Rating",
  watch: "Where to watch",
  button: "Button",
  accordion: "Accordion",
  pullquote: "Pull-quote",
  spacer: "Spacer",
  gallery: "Gallery",
};

const HAS_OPTIONS = new Set<string>(["callout", "rating", "proscons", "watch"]);

function RawBlockView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const [editing, setEditing] = useState(false);
  const [showOpts, setShowOpts] = useState(false);
  const source = (node.attrs.source as string) ?? "";
  const kind = (node.attrs.kind as RawKind) ?? "code";

  return (
    <NodeViewWrapper className="raw-block" contentEditable={false}>
      <div className="raw-block-bar">
        <span className="raw-block-kind">{KIND_LABEL[kind] ?? "Block"}</span>
        {HAS_OPTIONS.has(kind) && (
          <button type="button" onClick={() => setShowOpts((o) => !o)}>{showOpts ? "Hide options" : "Options"}</button>
        )}
        <button type="button" onClick={() => setEditing((e) => !e)}>
          {editing ? "Done" : kind === "titlecard" || kind === "image" ? "Edit" : "Edit source"}
        </button>
        <button type="button" onClick={() => deleteNode()}>Remove</button>
      </div>
      {showOpts && HAS_OPTIONS.has(kind) && (
        <div className="border-b border-line p-3">
          <BlockOptions kind={kind} source={source} onChange={(s) => updateAttributes({ source: s })} />
        </div>
      )}
      {editing ? (
        kind === "titlecard" ? (
          <div className="p-3"><TitleCardEditor source={source} onChange={(s) => updateAttributes({ source: s })} /></div>
        ) : kind === "image" ? (
          <div className="p-3"><ImageEditor source={source} onChange={(s) => updateAttributes({ source: s })} /></div>
        ) : (
          <textarea
            className="raw-block-source"
            value={source}
            autoFocus
            rows={Math.max(2, source.split("\n").length + 1)}
            onChange={(e) => updateAttributes({ source: e.target.value })}
          />
        )
      ) : (
        <div
          className="prose-article max-w-none"
          dangerouslySetInnerHTML={{ __html: markdownToHtml(source) || "<p style='color:#6c7090'>Empty block — click “Edit source”.</p>" }}
        />
      )}
    </NodeViewWrapper>
  );
}

const RawBlock = Node.create({
  name: "rawBlock",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return { source: { default: "" }, kind: { default: "code" } };
  },
  parseHTML() {
    return [{ tag: "div[data-raw-block]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-raw-block": "" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(RawBlockView);
  },
});

// Real, editable columns: a columnBlock holds column+, each column holds block+.
const Column = Node.create({
  name: "column",
  content: "block+",
  isolating: true,
  parseHTML() {
    return [{ tag: "div[data-column]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-column": "", class: "md-column" }), 0];
  },
});

const ColumnBlock = Node.create({
  name: "columnBlock",
  group: "block",
  content: "column+",
  parseHTML() {
    return [{ tag: "div[data-columns]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-columns": "", class: "md-columns" }), 0];
  },
});

const bm = "rounded-md px-2 py-1 text-sm font-medium text-snow transition hover:bg-accent/20";
const bmActive = "bg-accent/25 text-accent-bright";

export function RichEditor({ value, onChange }: { value: string; onChange: (markdown: string) => void }) {
  const [handleNode, setHandleNode] = useState<{ node: PMNode; pos: number } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const changeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        horizontalRule: false,
        link: { openOnClick: false, autolink: false },
      }),
      Placeholder.configure({
        includeChildren: false,
        placeholder: ({ node }) =>
          node.type.name === "heading" ? "Heading…" : "Write your story… or press / for blocks",
      }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      FontFamily,
      Subscript,
      Superscript,
      RawBlock,
      ColumnBlock,
      Column,
      SlashCommands,
    ],
    content: markdownToDoc(value),
    editorProps: {
      attributes: {
        class: "prose-article max-w-none min-h-[24rem] py-4 focus:outline-none",
      },
      // Drop a block dragged from the build palette at the drop position.
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false; // internal node drag (reorder) — let PM handle
        const key = event.dataTransfer?.getData(BLOCK_DND_MIME);
        const block = key ? PALETTE_MAP[key] : undefined;
        const ed = editorRef.current;
        if (!block || !ed) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (!at) return false;
        event.preventDefault();
        ed.chain().insertContentAt(at.pos, block.content).focus().run();
        return true;
      },
      // Paste smarts: image files upload; a bare video URL becomes an embed.
      handlePaste: (_view, event) => {
        const dt = event.clipboardData;
        const ed = editorRef.current;
        if (!dt || !ed) return false;
        const imageItem = Array.from(dt.items).find((it) => it.type.startsWith("image/"));
        if (imageItem) {
          const file = imageItem.getAsFile();
          if (file) {
            event.preventDefault();
            uploadImageToMedia(file).then(({ url }) => {
              if (url) ed.chain().focus().insertContent({ type: "rawBlock", attrs: { kind: "image", source: `![](${url})` } }).run();
            });
            return true;
          }
        }
        const text = dt.getData("text/plain").trim();
        if (text && !/\s/.test(text) && /^https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/|vimeo\.com\/)\S+$/.test(text)) {
          event.preventDefault();
          ed.chain().focus().insertContent({ type: "rawBlock", attrs: { kind: "embed", source: text } }).run();
          return true;
        }
        return false;
      },
    },
    // Serializing the whole doc to markdown on every keystroke is the hot path,
    // so debounce it. Blur flushes immediately, so Save/Publish (which blur the
    // editor first) always see the latest content.
    onUpdate: ({ editor }) => {
      if (changeTimer.current) clearTimeout(changeTimer.current);
      changeTimer.current = setTimeout(() => onChange(docToMarkdown(editor.getJSON())), 250);
    },
    onBlur: ({ editor }) => {
      if (changeTimer.current) clearTimeout(changeTimer.current);
      onChange(docToMarkdown(editor.getJSON()));
    },
  });

  useEffect(() => {
    editorRef.current = editor;
    if (!editor) return;
    const current = docToMarkdown(editor.getJSON());
    if (value !== current) editor.commands.setContent(markdownToDoc(value), { emitUpdate: false });
  }, [value, editor]);

  useEffect(() => () => {
    if (changeTimer.current) clearTimeout(changeTimer.current);
  }, []);

  if (!editor) {
    return <div className="min-h-[24rem] animate-pulse rounded-xl border border-line bg-panel2" />;
  }

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL:", prev ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  // Rewrite the current selection with AI (improve / shorten / expand).
  const runInlineAi = async (task: "improve" | "shorten" | "expand") => {
    const { from, to } = editor.state.selection;
    const text = editor.state.doc.textBetween(from, to, " ").trim();
    if (!text) return;
    setAiBusy(task);
    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task, text }),
      });
      const data = (await res.json()) as { result?: string };
      if (res.ok && data.result) editor.chain().focus().insertContentAt({ from, to }, data.result).run();
    } catch {
      /* ignore — leave the text as-is */
    } finally {
      setAiBusy(null);
    }
  };

  // Insert an empty paragraph after the hovered block and focus it (then "/").
  const addBlockBelow = () => {
    if (!handleNode) return;
    const end = handleNode.pos + handleNode.node.nodeSize;
    editor.chain().insertContentAt(end, { type: "paragraph" }).focus(end + 1).run();
  };

  return (
    <div className="rich-editor">
      <BubbleMenu
        editor={editor}
        className="bubble-menu"
        shouldShow={({ editor }) => {
          const sel = editor.state.selection;
          return sel instanceof TextSelection && !sel.empty;
        }}
      >
        <button type="button" className={`${bm} ${editor.isActive("bold") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
        <button type="button" className={`${bm} ${editor.isActive("italic") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></button>
        <button type="button" className={`${bm} ${editor.isActive("code") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleCode().run()}><code>{"<>"}</code></button>
        <button type="button" className={`${bm} ${editor.isActive("underline") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline"><u>U</u></button>
        <button type="button" className={`${bm} ${editor.isActive("strike") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough"><s>S</s></button>
        <button type="button" className={`${bm} ${editor.isActive("superscript") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleSuperscript().run()} title="Superscript">x²</button>
        <button type="button" className={`${bm} ${editor.isActive("subscript") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleSubscript().run()} title="Subscript">x₂</button>
        <ColorMenu editor={editor} />
        <FontMenu editor={editor} />
        <span className="mx-0.5 h-4 w-px bg-line" />
        <button type="button" className={`${bm} ${editor.isActive("heading", { level: 2 }) ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
        <button type="button" className={`${bm} ${editor.isActive("heading", { level: 3 }) ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>H3</button>
        <button type="button" className={`${bm} ${editor.isActive("blockquote") ? bmActive : ""}`} onClick={() => editor.chain().focus().toggleBlockquote().run()}>❝</button>
        <span className="mx-0.5 h-4 w-px bg-line" />
        <button type="button" className={`${bm} ${editor.isActive("link") ? bmActive : ""}`} onClick={setLink}>Link</button>
        <ArticleLinkButton editor={editor} />
        <span className="mx-0.5 h-4 w-px bg-line" />
        {(["improve", "shorten", "expand"] as const).map((task) => (
          <button key={task} type="button" className={bm} disabled={aiBusy !== null} onClick={() => runInlineAi(task)} title={`AI: ${task}`}>
            {aiBusy === task ? "…" : task === "improve" ? "✨ Improve" : task === "shorten" ? "Shorten" : "Expand"}
          </button>
        ))}
      </BubbleMenu>

      {/* Build menu toggle */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPaletteOpen((o) => !o)}
          className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${paletteOpen ? "border-accent/50 bg-accent/10 text-accent-bright" : "border-line text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"}`}
        >
          ＋ Add blocks
        </button>
        <span className="text-xs text-muted">
          drag onto the page · type <span className="font-mono text-accent-bright">/</span> · drag <span className="font-mono">⠿</span> to reorder
        </span>
      </div>

      <DragHandle
        editor={editor}
        className="drag-handle"
        onNodeChange={(data) => setHandleNode(data.node ? { node: data.node, pos: data.pos } : null)}
      >
        <button type="button" className="dh-add" title="Add block below" onMouseDown={(e) => e.preventDefault()} onClick={addBlockBelow}>＋</button>
        <span className="dh-grip" title="Drag to reorder">⠿</span>
      </DragHandle>

      <EditorContent editor={editor} />

      {/* Build palette — search, drag tiles onto the canvas, or click to insert */}
      {paletteOpen && <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setPaletteOpen(false)} aria-hidden />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-line bg-ink transition-transform ${paletteOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between p-3 pb-2">
          <h3 className="font-display text-sm font-semibold text-snow">Add blocks</h3>
          <button type="button" onClick={() => setPaletteOpen(false)} className="rounded-md px-2 py-0.5 text-muted hover:bg-accent/10 hover:text-accent-bright" aria-label="Close palette">✕</button>
        </div>
        <div className="px-3 pb-2">
          <input
            value={paletteQuery}
            onChange={(e) => setPaletteQuery(e.target.value)}
            placeholder="Search blocks…"
            className="w-full rounded-lg border border-line bg-panel2 px-3 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {(() => {
            const q = paletteQuery.trim().toLowerCase();
            const match = (s: string) => !q || s.toLowerCase().includes(q);
            const groups = BLOCK_GROUPS.map((g) => ({
              g,
              items: PALETTE_BLOCKS.filter((b) => b.group === g && (match(b.title) || match(b.key))),
            })).filter((x) => x.items.length > 0);
            const tpls = TEMPLATES.filter((t) => match(t.title) || match(t.hint));
            if (groups.length === 0 && tpls.length === 0) {
              return <p className="px-1 py-3 text-sm text-muted">No blocks match “{paletteQuery}”.</p>;
            }
            return (
              <>
                {groups.map(({ g, items }) => (
                  <div key={g} className="mb-3">
                    <p className="kicker mb-1.5">{g}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {items.map((b) => (
                        <button
                          key={b.key}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(BLOCK_DND_MIME, b.key);
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onClick={() => editor.chain().focus().insertContent(b.content).run()}
                          onMouseEnter={() => setPreview(b.preview)}
                          className="block-tile"
                          title={`Add ${b.title}`}
                        >
                          <span className="block-tile-icon">{TILE_ICON[b.key] ?? b.icon}</span>
                          <span className="truncate">{b.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {tpls.length > 0 && (
                  <div className="mb-3">
                    <p className="kicker mb-1.5">Templates</p>
                    <div className="space-y-2">
                      {tpls.map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => editor.chain().focus().insertContent(t.content).run()}
                          onMouseEnter={() => setPreview(null)}
                          className="flex w-full flex-col items-start rounded-lg border border-line bg-panel px-3 py-2 text-left transition hover:border-accent/50"
                          title={`Insert ${t.title}`}
                        >
                          <span className="text-sm font-medium text-snow">{t.title}</span>
                          <span className="text-xs text-muted">{t.hint}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {/* Live preview of the hovered block */}
        <div className="border-t border-line bg-panel/60 p-3">
          <p className="kicker mb-1.5">Preview</p>
          {preview ? (
            <div className="palette-preview prose-article max-h-44 overflow-auto rounded-lg border border-line bg-panel2 p-3" dangerouslySetInnerHTML={{ __html: markdownToHtml(preview) }} />
          ) : (
            <p className="text-xs text-muted">Hover a block to preview it.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
