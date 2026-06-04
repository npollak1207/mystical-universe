/**
 * The article font library — single source of truth shared by the font loader
 * (layout.tsx), the inline font picker, the article-level theme dropdowns, and
 * the renderer/bridge. Every key resolves to a CSS variable `--font-<key>`
 * declared by next/font in layout.tsx, so `fontVar(key)` is always valid.
 */

export type FontGroup = "Sans" | "Serif" | "Display" | "Mono";
export type FontOption = { key: string; label: string; group: FontGroup };

export const FONT_OPTIONS: FontOption[] = [
  { key: "inter", label: "Inter", group: "Sans" },
  { key: "dm-sans", label: "DM Sans", group: "Sans" },
  { key: "montserrat", label: "Montserrat", group: "Sans" },
  { key: "poppins", label: "Poppins", group: "Sans" },
  { key: "space-grotesk", label: "Space Grotesk", group: "Sans" },
  { key: "lora", label: "Lora", group: "Serif" },
  { key: "merriweather", label: "Merriweather", group: "Serif" },
  { key: "eb-garamond", label: "EB Garamond", group: "Serif" },
  { key: "source-serif", label: "Source Serif", group: "Serif" },
  { key: "playfair", label: "Playfair Display", group: "Display" },
  { key: "archivo", label: "Archivo", group: "Display" },
  { key: "oswald", label: "Oswald", group: "Display" },
  { key: "bebas-neue", label: "Bebas Neue", group: "Display" },
  { key: "roboto-slab", label: "Roboto Slab", group: "Display" },
  { key: "geist-mono", label: "Geist Mono", group: "Mono" },
  { key: "jetbrains-mono", label: "JetBrains Mono", group: "Mono" },
];

export const FONT_KEYS = new Set(FONT_OPTIONS.map((f) => f.key));
export const FONT_GROUPS: FontGroup[] = ["Sans", "Serif", "Display", "Mono"];

/** CSS value referencing a loaded font, e.g. `var(--font-lora)`. */
export const fontVar = (key: string) => `var(--font-${key})`;

/** Extract the font key from a `var(--font-key)` value (for serialization). */
export function fontKeyFromVar(value: string | undefined): string | null {
  const m = /--font-([\w-]+)/.exec(value ?? "");
  return m && FONT_KEYS.has(m[1]) ? m[1] : null;
}
