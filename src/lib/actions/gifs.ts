"use server";

/**
 * GIF search for the composer. Backed by KLIPY (preferred), then Tenor, then
 * Giphy — selected by whichever API key is present in the environment:
 *   KLIPY_API_KEY   — https://klipy.com/developers
 *   TENOR_API_KEY   — https://developers.google.com/tenor/guides/quickstart
 *   GIPHY_API_KEY   — https://developers.giphy.com/
 * With none set, the composer hides the GIF button (see `gifEnabled`).
 */

export type GifHit = { id: string; url: string; preview: string; alt: string };

export async function gifEnabled(): Promise<boolean> {
  return Boolean(process.env.KLIPY_API_KEY || process.env.TENOR_API_KEY || process.env.GIPHY_API_KEY);
}

type KlipyItem = {
  id: number | string;
  title?: string;
  file?: Record<string, { gif?: { url: string }; webp?: { url: string } }>;
};

export async function searchGifs(query: string): Promise<GifHit[]> {
  const q = query.trim();
  const klipy = process.env.KLIPY_API_KEY;
  const tenor = process.env.TENOR_API_KEY;
  const giphy = process.env.GIPHY_API_KEY;

  try {
    if (klipy) {
      const op = q ? "search" : "trending";
      const params = new URLSearchParams({ page: "1", per_page: "24", customer_id: "marquee-web" });
      if (q) params.set("q", q);
      const res = await fetch(`https://api.klipy.com/api/v1/${klipy}/gifs/${op}?${params}`, {
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: { data?: KlipyItem[] } };
      return (json.data?.data ?? [])
        .map((r) => ({
          id: String(r.id),
          url: r.file?.md?.gif?.url ?? r.file?.hd?.gif?.url ?? "",
          preview: r.file?.sm?.gif?.url ?? r.file?.xs?.gif?.url ?? r.file?.md?.gif?.url ?? "",
          alt: r.title || "GIF",
        }))
        .filter((g) => g.url);
    }

    if (tenor) {
      const endpoint = q
        ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}`
        : "https://tenor.googleapis.com/v2/featured?";
      const res = await fetch(
        `${endpoint}&key=${tenor}&client_key=marquee&limit=24&media_filter=gif,tinygif&contentfilter=high`,
        { cache: "no-store" },
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        results?: {
          id: string;
          content_description?: string;
          media_formats?: { gif?: { url: string }; tinygif?: { url: string } };
        }[];
      };
      return (json.results ?? [])
        .map((r) => ({
          id: r.id,
          url: r.media_formats?.gif?.url ?? "",
          preview: r.media_formats?.tinygif?.url ?? r.media_formats?.gif?.url ?? "",
          alt: r.content_description || "GIF",
        }))
        .filter((g) => g.url);
    }

    if (giphy) {
      const base = q ? "https://api.giphy.com/v1/gifs/search" : "https://api.giphy.com/v1/gifs/trending";
      const res = await fetch(
        `${base}?api_key=${giphy}${q ? `&q=${encodeURIComponent(q)}` : ""}&limit=24&rating=pg-13`,
        { cache: "no-store" },
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        data?: {
          id: string;
          title?: string;
          images?: {
            fixed_height?: { url: string };
            fixed_width_small?: { url: string };
          };
        }[];
      };
      return (json.data ?? [])
        .map((r) => ({
          id: r.id,
          url: r.images?.fixed_height?.url ?? "",
          preview: r.images?.fixed_width_small?.url ?? r.images?.fixed_height?.url ?? "",
          alt: r.title || "GIF",
        }))
        .filter((g) => g.url);
    }
  } catch {
    return [];
  }
  return [];
}
