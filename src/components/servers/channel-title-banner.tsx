import Image from "next/image";
import Link from "next/link";
import type { TitleEntity } from "@/lib/database.types";
import type { WatchProvider } from "@/lib/tmdb";
import { TitleRating } from "@/components/title-rating";

/**
 * Header strip shown above a Title Channel's chat/voice: the bound title's
 * backdrop, poster, year, community rating + the viewer's watched/rate
 * controls. Reuses the site's TitleRating widget so actions stay consistent.
 */
export function ChannelTitleBanner({
  title,
  avg,
  count,
  mine,
  watched,
  signedIn,
  watchCount,
  providers,
}: {
  title: TitleEntity;
  avg: number | null;
  count: number;
  mine: number | null;
  watched: boolean;
  signedIn: boolean;
  watchCount: number;
  providers: WatchProvider[];
}) {
  const year = title.release_date ? title.release_date.slice(0, 4) : null;
  return (
    <div className="relative overflow-hidden border-b border-line">
      {title.backdrop_url && (
        <>
          <Image src={title.backdrop_url} alt="" fill sizes="100vw" className="object-cover opacity-25" />
          <div className="absolute inset-0 bg-gradient-to-r from-panel via-panel/85 to-panel/40" />
        </>
      )}
      <div className="relative flex items-center gap-4 px-4 py-3">
        <Link href={`/title/${title.slug}`} className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg border border-line bg-faint">
          {title.poster_url && <Image src={title.poster_url} alt={title.name} fill sizes="48px" className="object-cover" />}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link href={`/title/${title.slug}`} className="truncate font-display font-semibold text-snow hover:text-accent-bright">
              {title.name}
            </Link>
            {year && <span className="text-sm text-muted">{year}</span>}
            {title.tmdb_rating != null && (
              <span className="text-xs text-amber-300">★ {Number(title.tmdb_rating).toFixed(1)}</span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
            {title.genres && title.genres.length > 0 && <span className="truncate">{title.genres.slice(0, 3).join(" · ")}</span>}
            {watchCount > 0 && <span>👁 {watchCount} watched</span>}
            {title.trailer_youtube_id && (
              <a
                href={`https://www.youtube.com/watch?v=${title.trailer_youtube_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-bright hover:underline"
              >
                ▶ Trailer
              </a>
            )}
          </div>
          {providers.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted">Stream:</span>
              {providers.slice(0, 5).map((p) => (
                <span key={p.name} className="relative inline-flex h-5 w-5 overflow-hidden rounded bg-faint" title={p.name}>
                  {p.logoUrl && <Image src={p.logoUrl} alt={p.name} fill sizes="20px" className="object-cover" />}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="shrink-0">
          <TitleRating titleId={title.id} avg={avg} count={count} mine={mine} watched={watched} signedIn={signedIn} />
        </div>
      </div>
    </div>
  );
}
