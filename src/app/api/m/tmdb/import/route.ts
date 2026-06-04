import { bearerUser, isStaffRole, unauthorized } from "@/lib/api-auth";
import { upsertTmdbTitle } from "@/lib/tmdb-import";
import type { TmdbMediaType } from "@/lib/tmdb";

/** Import (or refresh) a TMDB title into `titles`. Staff only. */
export async function POST(request: Request) {
  const user = await bearerUser(request);
  if (!user) return unauthorized();
  if (!isStaffRole(user.role)) return Response.json({ error: "Staff only." }, { status: 403 });

  let body: { tmdbId?: number; mediaType?: TmdbMediaType };
  try { body = await request.json(); } catch { return Response.json({ error: "Bad request." }, { status: 400 }); }
  if (!body.tmdbId || (body.mediaType !== "movie" && body.mediaType !== "tv")) {
    return Response.json({ error: "tmdbId and mediaType required." }, { status: 400 });
  }

  const result = await upsertTmdbTitle(body.tmdbId, body.mediaType);
  if ("error" in result) return Response.json({ error: result.error }, { status: 502 });
  return Response.json(result); // { id, slug }
}
