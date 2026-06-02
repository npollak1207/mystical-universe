import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";

import { getRecentVideos } from "@/lib/youtube";
import { YOUTUBE_URL } from "@/lib/site";
import { Container } from "@/components/ui/container";
import { VideoCard } from "@/components/video-card";

export const metadata: Metadata = {
  title: "Watch",
  description: "The latest videos from The Mystical Universe.",
};

export default function WatchPage() {
  return (
    <Container className="py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="kicker">The Channel</span>
          <h1 className="page-title mt-2 text-snow">Watch</h1>
        </div>
        <a
          href={YOUTUBE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-neon px-5 py-2.5 text-sm"
        >
          Subscribe on YouTube
        </a>
      </div>

      <Suspense fallback={<GridSkeleton />}>
        <WatchGrid />
      </Suspense>
    </Container>
  );
}

async function WatchGrid() {
  const videos = await getRecentVideos();

  if (videos.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
        <p className="text-lg text-snow">No videos to show yet.</p>
        <p className="mt-1 text-sm">
          Set <code className="rounded bg-panel2 px-1.5 py-0.5">NEXT_PUBLIC_YOUTUBE_CHANNEL_ID</code> to pull the channel feed, or{" "}
          <Link href="/search" className="text-accent-bright underline">browse reviews</Link>.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {videos.map((video) => (
        <VideoCard key={video.videoId} video={video} />
      ))}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="mt-8 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="leader aspect-video rounded-xl" />
      ))}
    </div>
  );
}
