import Link from "next/link";
import Image from "next/image";
import { cacheLife } from "next/cache";
import { format } from "date-fns";

import { fetchChannelVideos, type YoutubeVideo } from "@/lib/youtube";
import { YOUTUBE_URL } from "@/lib/site";
import { Container } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";

/**
 * Balanced-hub hero: the channel's latest video, cinematic and full-bleed,
 * with the headline and calls-to-action overlaid. Falls back to a text hero
 * when no channel is configured (or the feed is unreachable). Cached for hours.
 */
export async function ChannelHero() {
  "use cache";
  cacheLife("hours");

  const channelId = process.env.NEXT_PUBLIC_YOUTUBE_CHANNEL_ID;
  let videos: YoutubeVideo[] = [];
  if (channelId) {
    try {
      videos = await fetchChannelVideos(channelId);
    } catch {
      videos = [];
    }
  }

  const featured = videos[0];
  if (!featured) return <BrandHero />;

  return (
    <section className="spotlight border-b border-line">
      <Container className="py-10 sm:py-12">
        <Link
          href={`/watch/${featured.videoId}`}
          className="group relative block overflow-hidden rounded-2xl border border-line"
        >
          <div className="relative aspect-video w-full sm:aspect-[2/1] lg:aspect-[21/9]">
            <Image
              src={featured.thumbnailUrl}
              alt=""
              fill
              priority
              sizes="(max-width: 1200px) 100vw, 1152px"
              className="object-cover transition duration-700 group-hover:scale-[1.02]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-night via-night/25 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-night/70 to-transparent" />
            <span className="absolute left-1/2 top-1/2 flex h-[4.5rem] w-[4.5rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-white shadow-[0_14px_50px_-8px_var(--color-accent)] transition group-hover:scale-110">
              <svg viewBox="0 0 24 24" fill="currentColor" className="ml-1 h-8 w-8"><path d="M8 5v14l11-7z" /></svg>
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 max-w-2xl p-6 sm:p-9">
            <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-accent px-2.5 py-1 font-display text-[0.66rem] font-extrabold uppercase tracking-[0.16em] text-white">
                ▶ Latest Video
              </span>
              <span className="text-sm text-muted">{format(new Date(featured.publishedAt), "MMM d, yyyy")}</span>
            </div>
            <h1 className="hero-title text-white">{featured.title}</h1>
          </div>
        </Link>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <ButtonLink href={`/watch/${featured.videoId}`} size="lg">
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5"><path d="M8 5v14l11-7z" /></svg>
            Watch now
          </ButtonLink>
          <ButtonLink href="/search" variant="ghost" size="lg">
            Browse reviews
          </ButtonLink>
          <a
            href={YOUTUBE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto hidden text-sm font-semibold text-muted transition hover:text-accent-bright sm:block"
          >
            Subscribe on YouTube →
          </a>
        </div>
      </Container>
    </section>
  );
}

/** Text hero shown before a YouTube channel is wired up. */
function BrandHero() {
  return (
    <section className="spotlight border-b border-line">
      <Container className="py-20 sm:py-28">
        <span className="kicker">Now showing</span>
        <h1 className="hero-title mt-4 max-w-4xl text-snow">
          The movies and shows worth watching —{" "}
          <span className="text-accent">reviewed, ranked, explained.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Reviews, deep dives, and rankings on the films and TV everyone&apos;s talking
          about. The companion site to The Mystical Universe on YouTube.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <ButtonLink href="/search" size="lg">Explore reviews</ButtonLink>
          <a
            href={YOUTUBE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-[0.7rem] border border-line px-6 py-3.5 font-display text-[0.95rem] font-extrabold uppercase tracking-[0.02em] text-snow transition hover:border-accent"
          >
            Watch on YouTube
          </a>
        </div>
      </Container>
    </section>
  );
}
