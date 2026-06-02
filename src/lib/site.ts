/**
 * Canonical site-wide constants used by metadata, sitemap, robots, RSS,
 * Open Graph images, and structured data. Keep the URL free of a trailing slash.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

export const SITE_NAME = "The Mystical Universe";

export const SITE_DESCRIPTION =
  "Reviews, rankings, explainers, and deep dives on the movies and TV worth watching — the companion site to The Mystical Universe on YouTube.";

export const YOUTUBE_URL = "https://www.youtube.com/@themysticaluniverse9493";

/** Brand palette (kept in sync with globals.css) for use in generated images. */
export const BRAND = {
  ink: "#08080a",
  paper: "#f5f4f7",
  cyan: "#8b5cf6",
  grape: "#8b5cf6",
  magenta: "#a78bfa",
  gold: "#ffb43d",
} as const;
