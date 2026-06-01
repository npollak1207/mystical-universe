/**
 * Canonical site-wide constants used by metadata, sitemap, robots, RSS,
 * Open Graph images, and structured data. Keep the URL free of a trailing slash.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

export const SITE_NAME = "The Mystical Universe";

export const SITE_DESCRIPTION =
  "Reviews, explainers, theories, and deep dives on movies, TV, and the unexplained — the companion site to The Mystical Universe on YouTube.";

export const YOUTUBE_URL = "https://www.youtube.com/@themysticaluniverse9493";

/** Brand palette (kept in sync with globals.css) for use in generated images. */
export const BRAND = {
  ink: "#0c0e26",
  paper: "#ffffff",
  cyan: "#06adc9",
  grape: "#6d3cf5",
  magenta: "#e6197f",
  gold: "#e89400",
} as const;
