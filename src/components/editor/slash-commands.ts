import { Extension, type Editor, type Range, type JSONContent } from "@tiptap/core";
import Suggestion, { type SuggestionProps, type SuggestionKeyDownProps } from "@tiptap/suggestion";
import { PALETTE_BLOCKS, TEMPLATES } from "@/components/editor/blocks";

/**
 * The "/" slash command menu. Items are derived from the shared block
 * catalogue (blocks.ts) so the slash menu and the drag palette always offer the
 * same blocks. Prose blocks convert the current line (setNode/toggle); advanced
 * blocks and templates are inserted as content. Rendered as a plain-DOM popover.
 */

type Cmd = {
  title: string;
  hint: string;
  keywords: string;
  run: (editor: Editor, range: Range) => void;
};

/** Apply a block at the slash range — convert prose in place, insert the rest. */
function applyBlock(editor: Editor, range: Range, content: JSONContent) {
  const chain = editor.chain().focus().deleteRange(range);
  switch (content.type) {
    case "heading":
      chain.setNode("heading", content.attrs ?? {}).run();
      break;
    case "bulletList":
      chain.toggleBulletList().run();
      break;
    case "orderedList":
      chain.toggleOrderedList().run();
      break;
    case "blockquote":
      chain.toggleBlockquote().run();
      break;
    case "paragraph":
      chain.setParagraph().run();
      break;
    default:
      chain.insertContent(content).run();
  }
}

const COMMANDS: Cmd[] = [
  ...PALETTE_BLOCKS.map((b) => ({
    title: b.title,
    hint: b.group,
    keywords: `${b.title} ${b.key} ${b.group}`.toLowerCase(),
    run: (editor: Editor, range: Range) => applyBlock(editor, range, b.content),
  })),
  ...TEMPLATES.map((t) => ({
    title: t.title,
    hint: `Template · ${t.hint}`,
    keywords: `${t.title} ${t.hint} template`.toLowerCase(),
    run: (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range).insertContent(t.content).run(),
  })),
];

function popup() {
  const el = document.createElement("div");
  el.className = "slash-menu";
  let items: Cmd[] = [];
  let selected = 0;
  let onPick: (c: Cmd) => void = () => {};

  const paint = () => {
    el.innerHTML = "";
    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "slash-empty";
      empty.textContent = "No matching blocks";
      el.appendChild(empty);
      return;
    }
    items.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "slash-item" + (i === selected ? " is-active" : "");
      b.innerHTML = `<span class="slash-title">${c.title}</span><span class="slash-hint">${c.hint}</span>`;
      b.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        onPick(c);
      });
      b.addEventListener("mouseenter", () => {
        selected = i;
        paint();
      });
      el.appendChild(b);
    });
  };

  const place = (rect: (() => DOMRect | null) | null | undefined) => {
    const r = rect?.();
    if (!r) return;
    el.style.position = "absolute";
    el.style.top = `${window.scrollY + r.bottom + 6}px`;
    el.style.left = `${window.scrollX + r.left}px`;
  };

  return {
    mount(props: SuggestionProps<Cmd>) {
      items = props.items;
      selected = 0;
      onPick = (c) => props.command(c);
      document.body.appendChild(el);
      place(props.clientRect);
      paint();
    },
    update(props: SuggestionProps<Cmd>) {
      items = props.items;
      selected = Math.min(selected, Math.max(0, items.length - 1));
      onPick = (c) => props.command(c);
      place(props.clientRect);
      paint();
    },
    keydown(props: SuggestionKeyDownProps): boolean {
      if (props.event.key === "ArrowDown") {
        selected = items.length ? (selected + 1) % items.length : 0;
        paint();
        return true;
      }
      if (props.event.key === "ArrowUp") {
        selected = items.length ? (selected - 1 + items.length) % items.length : 0;
        paint();
        return true;
      }
      if (props.event.key === "Enter") {
        if (items[selected]) onPick(items[selected]);
        return true;
      }
      if (props.event.key === "Escape") return true;
      return false;
    },
    destroy() {
      el.remove();
    },
  };
}

export const SlashCommands = Extension.create({
  name: "slashCommands",
  addProseMirrorPlugins() {
    return [
      Suggestion<Cmd>({
        editor: this.editor,
        char: "/",
        allowSpaces: false,
        startOfLine: false,
        command: ({ editor, range, props }) => props.run(editor, range),
        items: ({ query }) => {
          const q = query.toLowerCase();
          return COMMANDS.filter((c) => c.keywords.includes(q));
        },
        render: () => {
          const view = popup();
          return {
            onStart: (props) => view.mount(props),
            onUpdate: (props) => view.update(props),
            onKeyDown: (props) => view.keydown(props),
            onExit: () => view.destroy(),
          };
        },
      }),
    ];
  },
});
