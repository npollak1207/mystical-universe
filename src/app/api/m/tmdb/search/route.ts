import { bearerUser, unauthorized } from "@/lib/api-auth";
import { searchTmdb, trendingTmdb, popularTmdb, topRatedTmdb, tmdbEnabled } from "@/lib/tmdb";

/** TMDB search/browse for the iOS app. `?q=` searches; otherwise `?tab=`. */
export async function GET(request: Request) {
  if (!(await bearerUser(request))) return unauthorized();
  if (!tmdbEnabled()) return Response.json({ error: "TMDB not configured." }, { status: 503 });

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const tab = url.searchParams.get("tab") ?? "trending";

  try {
    if (q) return Response.json({ results: await searchTmdb(q) });
    switch (tab) {
      case "movies": return Response.json({ results: await popularTmdb("movie") });
      case "tv":     return Response.json({ results: await popularTmdb("tv") });
      case "top":    return Response.json({ results: await topRatedTmdb("movie") });
      default:       return Response.json({ results: await trendingTmdb() });
    }
  } catch {
    return Response.json({ error: "TMDB request failed." }, { status: 502 });
  }
}
