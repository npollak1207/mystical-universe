import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getTitleBySlug, getArticlesByTitle, getSimilarTitles } from "@/lib/queries";
import { getServersForTitle } from "@/lib/servers";
import { getCurrentProfile } from "@/lib/dal";
import { getTitleRatingSummary, isWatched, getUserLists, getTitlePosts, getTitleRatingHistogram } from "@/lib/social";
import { PostComposer } from "@/components/post-composer";
import { TitleDiscussion } from "@/components/title-discussion";
import { ArticleCard } from "@/components/article-card";
import { YoutubeEmbed } from "@/components/youtube-embed";
import { ScoreBadge } from "@/components/review";
import { SectionHeader } from "@/components/ui/section-header";
import { FollowControl } from "@/components/follow-control";
import { TitleRating } from "@/components/title-rating";
import { AddToList } from "@/components/add-to-list";
import { ShareButtons } from "@/components/share-buttons";
import { SITE_URL } from "@/lib/site";
import { Star, Clock } from "@/components/icons";
import { getTitleExtras, recommendationsTmdb } from "@/lib/tmdb";
import type { TitleKind } from "@/lib/database.types";

const KIND_LABEL: Record<TitleKind, string> = {
  movie: "Movie",
  tv: "TV Series",
  other: "Title",
};

const ACCENT: Record<string, string> = {
  "accent-bright": "text-accent-bright",
  gold: "text-gold",
  snow: "text-snow",
};

/** One rating "card" in the dual-rating panel (all on a 0–10 scale). */
function ScoreTile({ label, value, sub, accent }: { label: string; value: string; sub: string; accent: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 text-center">
      <p className="kicker">{label}</p>
      <p className={`mt-1 font-display text-2xl font-extrabold ${ACCENT[accent] ?? "text-snow"}`}>
        {value}
        {value !== "—" && <span className="text-sm font-normal text-muted">/10</span>}
      </p>
      <p className="text-xs text-muted">{sub}</p>
    </div>
  );
}

/** A labelled row of streaming-provider logos (omits itself when empty). */
function ProviderRow({ label, items }: { label: string; items: { name: string; logoUrl: string | null }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 flex-none text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      <div className="flex flex-wrap gap-2">
        {items.map((p) => (
          <span key={p.name} className="flex items-center gap-1.5 rounded-full border border-line bg-panel2 py-1 pl-1 pr-2.5 text-xs text-[#cdcdd4]" title={p.name}>
            {p.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.logoUrl} alt="" className="h-5 w-5 rounded" />
            ) : null}
            {p.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await getTitleBySlug(slug);
  return { title: title?.name ?? "Title" };
}

export default function TitlePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="leader h-96 rounded-2xl" />}>
        {params.then(({ slug }) => (
          <TitleView slug={slug} />
        ))}
      </Suspense>
    </div>
  );
}

async function TitleView({ slug }: { slug: string }) {
  const title = await getTitleBySlug(slug);
  if (!title) notFound();

  const profile = await getCurrentProfile();
  const mediaType = title.kind === "tv" ? "tv" : "movie";
  const [articles, ratingSummary, watched, lists, posts, histogram, similar, extras, recs, communities] = await Promise.all([
    getArticlesByTitle(title.id, 30),
    getTitleRatingSummary(title.id, profile?.id ?? null),
    isWatched(title.id, profile?.id ?? null),
    profile ? getUserLists(profile.id) : Promise.resolve([]),
    getTitlePosts(title.id, profile?.id ?? null, 30),
    getTitleRatingHistogram(title.id),
    getSimilarTitles(title.kind, title.id, 6),
    title.tmdb_id ? getTitleExtras(title.tmdb_id, mediaType) : Promise.resolve(null),
    title.tmdb_id ? recommendationsTmdb(title.tmdb_id, mediaType) : Promise.resolve([]),
    getServersForTitle(title.id),
  ]);
  const maxBucket = Math.max(1, ...histogram);
  const providers = extras?.providers;
  const hasProviders = Boolean(
    providers && (providers.flatrate.length || providers.rent.length || providers.buy.length),
  );

  const kicker = KIND_LABEL[title.kind] ?? "Title";
  const year = title.release_date ? new Date(title.release_date).getFullYear() : null;

  const scores = articles
    .filter((a) => a.kind === "review" && a.review_score != null)
    .map((a) => a.review_score as number);
  const avgScore = scores.length
    ? Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 10) / 10
    : null;

  return (
    <>
      {title.backdrop_url && (
        <div className="relative -mx-4 mb-6 h-44 overflow-hidden sm:-mx-6 sm:h-64 sm:rounded-2xl">
          <Image src={title.backdrop_url} alt="" fill sizes="100vw" className="object-cover" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-night via-night/50 to-night/10" />
        </div>
      )}
      <header className="flex flex-col gap-6 border-b border-line pb-8 sm:flex-row">
        <div className="relative aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-2xl border border-line bg-faint">
          {title.poster_url && (
            <Image
              src={title.poster_url}
              alt={title.name}
              fill
              sizes="176px"
              className="object-cover"
              priority
            />
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center">
          <p className="kicker">{kicker}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-4">
            <h1 className="page-title text-snow">{title.name}</h1>
            {avgScore != null && (
              <span className="flex items-center gap-2">
                <ScoreBadge score={avgScore} size="md" />
                <span className="text-xs text-muted">
                  avg · {scores.length} review{scores.length === 1 ? "" : "s"}
                </span>
              </span>
            )}
          </div>
          {title.tagline && <p className="mt-1 text-[#cdcdd4] italic">“{title.tagline}”</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            {year !== null && !Number.isNaN(year) && <span>{year}</span>}
            {title.tmdb_rating != null && (
              <span className="inline-flex items-center gap-1 text-gold">
                <Star className="h-3.5 w-3.5" fill /> {title.tmdb_rating.toFixed(1)}
                <span className="text-muted">TMDB</span>
              </span>
            )}
            {title.runtime != null && title.runtime > 0 && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {title.runtime} min
              </span>
            )}
            {extras?.director && (
              <span>{title.kind === "tv" ? "Created by" : "Directed by"} <span className="text-snow">{extras.director}</span></span>
            )}
          </div>
          {title.genres && title.genres.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {title.genres.map((g) => (
                <span key={g} className="rounded-full border border-line bg-panel2 px-2.5 py-0.5 text-xs text-[#cdcdd4]">
                  {g}
                </span>
              ))}
            </div>
          )}
          {title.synopsis && <p className="mt-4 max-w-2xl text-[#cdcdd4]">{title.synopsis}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <FollowControl
              targetType="title"
              targetId={title.id}
              labels={{ follow: "+ Watchlist", following: "On your watchlist" }}
            />
            <AddToList
              titleId={title.id}
              lists={lists.map((l) => ({ id: l.id, title: l.title }))}
              signedIn={Boolean(profile)}
            />
          </div>
        </div>
      </header>

      <section className="max-w-md space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ScoreTile
            label="Community"
            value={ratingSummary.count ? ratingSummary.avg!.toFixed(1) : "—"}
            sub={ratingSummary.count ? `${ratingSummary.count} rating${ratingSummary.count === 1 ? "" : "s"}` : "no ratings yet"}
            accent="accent-bright"
          />
          <ScoreTile
            label="TMDB"
            value={title.tmdb_rating != null ? title.tmdb_rating.toFixed(1) : "—"}
            sub="official"
            accent="gold"
          />
          {avgScore != null && (
            <ScoreTile label="Critic" value={String(avgScore)} sub={`${scores.length} review${scores.length === 1 ? "" : "s"}`} accent="snow" />
          )}
        </div>
        <TitleRating
          titleId={title.id}
          avg={ratingSummary.avg}
          count={ratingSummary.count}
          mine={ratingSummary.mine}
          watched={watched}
          signedIn={Boolean(profile)}
        />
        {ratingSummary.count > 0 && (
          <div className="rounded-2xl border border-line bg-panel p-4">
            <p className="kicker mb-2">Rating distribution</p>
            <div className="flex items-end gap-1" style={{ height: 64 }}>
              {histogram.map((n, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-accent/60"
                    style={{ height: `${Math.round((n / maxBucket) * 52)}px` }}
                    title={`${i + 1}: ${n}`}
                  />
                  <span className="text-[10px] text-muted">{i + 1}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <ShareButtons url={`${SITE_URL}/title/${title.slug}`} title={title.name} />
      </section>

      {hasProviders ? (
        <section>
          <SectionHeader title="Where to watch" />
          <div className="space-y-3">
            <ProviderRow label="Stream" items={providers!.flatrate} />
            <ProviderRow label="Rent" items={providers!.rent} />
            <ProviderRow label="Buy" items={providers!.buy} />
          </div>
          {providers!.link && (
            <a href={providers!.link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm text-accent-bright hover:underline">
              More options on TMDB →
            </a>
          )}
          <p className="mt-2 text-xs text-muted">US availability · powered by JustWatch</p>
        </section>
      ) : title.where_to_watch ? (
        <section>
          <SectionHeader title="Where to watch" />
          <p className="text-[#cdcdd4]">{title.where_to_watch}</p>
        </section>
      ) : null}

      {title.trailer_youtube_id && (
        <section>
          <SectionHeader title="Trailer" />
          <YoutubeEmbed videoId={title.trailer_youtube_id} title={`${title.name} trailer`} />
        </section>
      )}

      {title.top_cast && title.top_cast.length > 0 && (
        <section>
          <SectionHeader title="Cast" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {title.top_cast.map((c, i) => (
              <div key={`${c.name}-${i}`} className="text-center">
                <div className="relative mx-auto aspect-[2/3] w-full overflow-hidden rounded-xl border border-line bg-faint">
                  {c.profile_url ? (
                    <Image src={c.profile_url} alt={c.name} fill sizes="120px" className="object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-2xl font-bold text-muted">
                      {c.name.charAt(0)}
                    </div>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-1 text-sm font-medium text-snow">{c.name}</p>
                {c.character && <p className="line-clamp-1 text-xs text-muted">{c.character}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeader title="Coverage" />
        {articles.length === 0 ? (
          <p className="text-muted">No articles about this title yet.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        )}
      </section>

      {communities.length > 0 && (
        <section>
          <SectionHeader title="Communities" />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {communities.map((s) => (
              <Link
                key={s.id}
                href={`/servers/${s.slug}`}
                className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3 hover:border-accent/50"
              >
                <div
                  className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-panel2 bg-cover bg-center text-sm font-bold text-snow"
                  style={s.icon_url ? { backgroundImage: `url(${s.icon_url})` } : undefined}
                >
                  {!s.icon_url && s.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium text-snow">{s.name}</p>
                  {s.description && <p className="truncate text-xs text-muted">{s.description}</p>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeader title="Discussion" />
        {profile && (
          <div className="mb-4">
            <PostComposer
              titles={[]}
              attachTitle={{ id: title.id, name: title.name }}
              episodeMode={title.kind === "tv"}
              placeholder={title.kind === "tv" ? `Discuss an episode of ${title.name}… (add S/E)` : `Say something about ${title.name}…`}
            />
          </div>
        )}
        <TitleDiscussion
          posts={posts}
          titleKind={title.kind}
          signedIn={Boolean(profile)}
          viewerId={profile?.id ?? null}
        />
      </section>

      {recs.length > 0 ? (
        <section>
          <SectionHeader title="More like this" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {recs.map((r) => (
              <Link key={`${r.mediaType}-${r.tmdbId}`} href={`/title/tmdb/${r.mediaType}/${r.tmdbId}`} className="group block">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-line bg-faint">
                  {r.posterUrl && <Image src={r.posterUrl} alt={r.name} fill sizes="120px" className="object-cover" />}
                </div>
                <p className="mt-1.5 truncate text-xs text-muted group-hover:text-accent-bright">{r.name}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : similar.length > 0 ? (
        <section>
          <SectionHeader title="More like this" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {similar.map((t) => (
              <Link key={t.id} href={`/title/${t.slug}`} className="group block">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-line bg-faint">
                  {t.poster_url && <Image src={t.poster_url} alt={t.name} fill sizes="120px" className="object-cover" />}
                </div>
                <p className="mt-1.5 truncate text-xs text-muted group-hover:text-accent-bright">{t.name}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
