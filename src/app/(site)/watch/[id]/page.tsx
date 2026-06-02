import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";

import { getRecentVideos, type YoutubeVideo } from "@/lib/youtube";
import { getArticleByYoutubeId } from "@/lib/queries";
import { YOUTUBE_URL } from "@/lib/site";
import { Container } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const videos = await getRecentVideos();
  const video = videos.find((v) => v.videoId === id);
  return { title: video?.title ?? "Watch", description: video?.description?.slice(0, 160) };
}

export default function WatchVideoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Container className="py-8">
      <Suspense fallback={<WatchSkeleton />}>
        {params.then(({ id }) => (
          <WatchView id={id} />
        ))}
      </Suspense>
    </Container>
  );
}

async function WatchView({ id }: { id: string }) {
  const [videos, article] = await Promise.all([
    getRecentVideos(),
    getArticleByYoutubeId(id),
  ]);
  const video = videos.find((v) => v.videoId === id);
  const related = videos.filter((v) => v.videoId !== id).slice(0, 6);

  const title = video?.title ?? article?.title ?? "Video";
  const description = video?.description ?? article?.dek ?? "";

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div>
        <div className="overflow-hidden rounded-2xl border border-line bg-black">
          <div className="relative aspect-video w-full">
            <iframe
              className="absolute inset-0 h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>

        <h1 className="mt-5 font-display text-2xl font-extrabold leading-tight tracking-tight text-snow sm:text-[1.9rem]">
          {title}
        </h1>
        {video && (
          <p className="mt-2 text-sm text-muted">
            Published {format(new Date(video.publishedAt), "MMMM d, yyyy")}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          {article && (
            <ButtonLink href={`/article/${article.slug}`} variant="primary" size="md">
              Read the review
            </ButtonLink>
          )}
          <ButtonLink href={video?.url ?? `https://www.youtube.com/watch?v=${id}`} variant="ghost" size="md">
            Watch on YouTube ↗
          </ButtonLink>
          <a
            href={YOUTUBE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center text-sm font-semibold text-muted transition hover:text-accent-bright"
          >
            Subscribe →
          </a>
        </div>

        {description && (
          <div className="mt-6 whitespace-pre-line rounded-xl border border-line bg-panel p-5 text-[0.95rem] leading-relaxed text-[#cdcdd4]">
            {description}
          </div>
        )}
      </div>

      <aside>
        <h2 className="mb-4 font-display text-[0.82rem] font-extrabold uppercase tracking-[0.06em] text-muted">
          Up Next
        </h2>
        {related.length === 0 ? (
          <p className="text-sm text-muted">No other videos yet.</p>
        ) : (
          <div className="space-y-4">
            {related.map((v) => (
              <UpNext key={v.videoId} video={v} />
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}

function UpNext({ video }: { video: YoutubeVideo }) {
  return (
    <Link href={`/watch/${video.videoId}`} className="group flex gap-3">
      <div className="relative aspect-video w-36 flex-none overflow-hidden rounded-lg border border-line bg-faint">
        <Image src={video.thumbnailUrl} alt="" fill sizes="144px" className="object-cover transition group-hover:scale-105" />
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 font-display text-[0.86rem] font-bold leading-tight text-snow transition group-hover:text-accent-bright">
          {video.title}
        </h3>
        <p className="mt-1 text-xs text-muted">{format(new Date(video.publishedAt), "MMM d, yyyy")}</p>
      </div>
    </Link>
  );
}

function WatchSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div>
        <div className="leader aspect-video w-full rounded-2xl" />
        <div className="leader mt-5 h-8 w-3/4 rounded" />
      </div>
      <div className="space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="leader h-20 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
