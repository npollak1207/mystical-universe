import Image from "next/image";
import { cacheLife } from "next/cache";

import { fetchChannelVideos, type YoutubeVideo } from "@/lib/youtube";

const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@themysticaluniverse9493";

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
      <div className="mb-5 mt-14 flex items-end justify-between border-b border-line pb-2">
        <h2 className="flex items-center gap-2.5 font-display text-2xl font-bold text-ink">
          <span className="inline-block h-5 w-1.5 rounded-full bg-[image:var(--brand-gradient)]" /> Latest videos
        </h2>
        <a
          href={YOUTUBE_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-grape transition hover:text-magenta"
        >
          Subscribe →
        </a>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {videos.slice(0, limit).map((video) => (
          <a
            key={video.videoId}
            href={video.url}
            target="_blank"
            rel="noopener noreferrer"
            className="card group flex flex-col overflow-hidden"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-cloud">
              <Image
                fill
                sizes="(max-width:768px) 100vw, 25vw"
                className="object-cover transition duration-500 group-hover:scale-105"
                src={video.thumbnailUrl}
                alt=""
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/70 text-white">
                  ▶
                </span>
              </div>
            </div>
            <div className="p-3">
              <h3 className="line-clamp-2 font-display text-sm font-semibold text-ink group-hover:text-grape">
                {video.title}
              </h3>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
