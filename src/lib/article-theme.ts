import type { CSSProperties } from "react";
import { FONT_KEYS, fontVar } from "@/lib/article-fonts";

/**
 * Per-article theme (stored in articles.theme jsonb). Pure helpers so both the
 * published article page and the editor's live canvas style identically.
 * Heading/body fonts are font KEYS from the shared library (article-fonts).
 */
export type ArticleTheme = {
  accent?: string; // hex like #a78bfa
  width?: "standard" | "wide";
  dropcap?: boolean;
  hero?: "standard" | "full" | "gradient";
  headingFont?: string; // font key (e.g. "playfair"); undefined = site default
  bodyFont?: string; // font key (e.g. "lora"); undefined = site default
};

const HEX = /^#[0-9a-fA-F]{3,8}$/;

/** Normalize an unknown value (from jsonb / a form field) into a safe theme. */
export function parseTheme(raw: unknown): ArticleTheme {
  if (!raw || typeof raw !== "object") return {};
  const t = raw as Record<string, unknown>;
  const out: ArticleTheme = {};
  if (typeof t.accent === "string" && HEX.test(t.accent)) out.accent = t.accent;
  if (t.width === "wide") out.width = "wide";
  if (t.dropcap === true) out.dropcap = true;
  if (t.hero === "full" || t.hero === "gradient") out.hero = t.hero;
  if (typeof t.headingFont === "string" && FONT_KEYS.has(t.headingFont)) out.headingFont = t.headingFont;
  if (typeof t.bodyFont === "string" && FONT_KEYS.has(t.bodyFont)) out.bodyFont = t.bodyFont;
  // Back-compat with the earlier limited `font` field.
  if (!out.bodyFont && typeof t.font === "string" && FONT_KEYS.has(t.font)) out.bodyFont = t.font;
  return out;
}

/** Inline style: accent CSS-var overrides + heading/body font vars. */
export function themeStyle(theme: ArticleTheme): CSSProperties {
  const style: Record<string, string> = {};
  if (theme.accent) {
    style["--color-accent"] = theme.accent;
    style["--color-accent-bright"] = theme.accent;
    style["--color-accent-soft"] = `${theme.accent}26`; // ~15% alpha
  }
  if (theme.headingFont) style["--article-head-font"] = fontVar(theme.headingFont);
  if (theme.bodyFont) style["--article-body-font"] = fontVar(theme.bodyFont);
  return style as CSSProperties;
}

/** Tailwind max-width class for the body width option. */
export function themeWidthClass(theme: ArticleTheme): string {
  return theme.width === "wide" ? "max-w-5xl" : "max-w-3xl";
}

/** Marker class applied when any custom font is set (drives the CSS in globals). */
export function themeFontClass(theme: ArticleTheme): string {
  return theme.headingFont || theme.bodyFont ? "article-fonts" : "";
}
