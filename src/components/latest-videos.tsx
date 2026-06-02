import { cacheLife } from "next/cache";

import { fetchChannelVideos, type YoutubeVideo } from "@/lib/youtube";
import { SectionHeader } from "@/components/ui/section-header";
import { VideoCard } from "@/components/video-card";

export async function LatestVideos({ limit = 4 }: { limit?: number }) {
  "use cache";
  cacheLife("hours");

  const channelId = process.env.NEXT_PUBLIC_YOUTUBE_CHANNEL_ID;
  if (!channelId) return null;

  let videos: YoutubeVideo[];
  try {
    videos = await fetchChannelVideos(channelId);
  } catch {
    return null;
  }

  if (!videos || videos.length === 0) return null;

  return (
    <section>
      <SectionHeader title="Latest Videos" href="/watch" actionLabel="All videos →" />
      <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
        {videos.slice(0, limit).map((video) => (
          <VideoCard key={video.videoId} video={video} />
        ))}
      </div>
    </section>
  );
}
