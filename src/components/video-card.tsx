import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import type { YoutubeVideo } from "@/lib/youtube";

/** Thumbnail card for a channel video — links to the on-site watch page. */
export function VideoCard({ video }: { video: YoutubeVideo }) {
  return (
    <Link href={`/watch/${video.videoId}`} className="group flex flex-col">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-line bg-faint">
        <Image
          src={video.thumbnailUrl}
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, 25vw"
          className="object-cover transition duration-500 group-hover:scale-105"
        />
        <span className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 transition group-hover:opacity-100" />
        <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-night/55 ring-1 ring-white/30 backdrop-blur-sm transition group-hover:bg-accent group-hover:ring-accent">
          <svg viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-5 w-5 text-white"><path d="M8 5v14l11-7z" /></svg>
        </span>
      </div>
      <h3 className="mt-3 line-clamp-2 font-display text-[0.95rem] font-bold leading-snug text-snow transition group-hover:text-accent-bright">
        {video.title}
      </h3>
      {video.publishedAt && (
        <p className="mt-1 text-xs text-muted">{format(new Date(video.publishedAt), "MMM d, yyyy")}</p>
      )}
    </Link>
  );
}
