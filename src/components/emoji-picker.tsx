"use client";

import { useEffect, useRef, useState } from "react";

// A compact, dependency-free emoji picker. Curated common set grouped by
// category — enough for everyday posting without shipping a 1MB emoji db.
const GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: "Smileys",
    emojis: "😀 😁 😂 🤣 😊 😅 😍 😘 😎 🤩 🥳 😉 🙂 🙃 😇 🤔 🤨 😴 😭 😤 😱 😡 🥺 😬 🙄 😏 🤯 🤗 🤫 😶".split(" "),
  },
  {
    label: "Gestures",
    emojis: "👍 👎 👏 🙌 🙏 🤝 💪 👀 👋 🤙 ✌️ 🤞 🫶 👌 🤌 ✊ 👊 🫡 🖐️ 🤟".split(" "),
  },
  {
    label: "Hearts",
    emojis: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❣️ 💕 💞 💯 🔥 ✨ ⭐ 🌟 💫 🎉 🎊".split(" "),
  },
  {
    label: "Film & TV",
    emojis: "🎬 🎥 📺 🍿 🎞️ 🎟️ 🏆 🎭 📽️ 🎙️ 🕹️ 👻 🦸 🦹 🛸 🗡️ ⚔️ 💀 👽 🤖".split(" "),
  },
  {
    label: "Objects",
    emojis: "🎵 🎶 💡 📌 📷 ☕ 🍕 🍻 🎂 🌈 🌙 ☀️ ⚡ 💥 ❓ ❗ ✅ ❌ ➡️ 💬".split(" "),
  },
];

export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="absolute z-40 mt-2 w-72 rounded-2xl border border-line bg-panel2 p-2 shadow-2xl"
    >
      <div className="mb-2 flex gap-1 border-b border-line pb-2">
        {GROUPS.map((g, i) => (
          <button
            key={g.label}
            type="button"
            onClick={() => setTab(i)}
            className={`rounded-lg px-2 py-1 text-lg leading-none ${i === tab ? "bg-accent/15" : "hover:bg-faint"}`}
            title={g.label}
          >
            {g.emojis[0]}
          </button>
        ))}
      </div>
      <div className="grid max-h-44 grid-cols-8 gap-0.5 overflow-y-auto">
        {GROUPS[tab].emojis.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => onPick(e)}
            className="rounded-lg p-1 text-xl leading-none hover:bg-accent/15"
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
