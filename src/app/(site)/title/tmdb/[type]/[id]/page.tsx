import { redirect } from "next/navigation";
import { upsertTmdbTitle } from "@/lib/tmdb-import";

// Always dynamic: imports from TMDB + writes to the DB, then redirects.
export const unstable_instant = false;

/**
 * Import-on-click bridge: discovery cards link here. We upsert the TMDB title
 * into our DB, then redirect to its canonical /title/[slug] page.
 */
export default async function TmdbImportRedirect({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  const mediaType = type === "tv" ? "tv" : "movie";
  const tmdbId = Number(id);
  if (!Number.isFinite(tmdbId)) redirect("/titles");

  const res = await upsertTmdbTitle(tmdbId, mediaType);
  if ("error" in res) redirect("/titles");
  redirect(`/title/${res.slug}`);
}
