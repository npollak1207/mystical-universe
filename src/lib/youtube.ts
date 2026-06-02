import "server-only";

import { cacheLife } from "next/cache";
import { XMLParser } from "fast-xml-parser";

/**
 * Reads a YouTube channel's public RSS feed and returns recent videos.
 * No API key required — the feed lives at:
 *   https://www.youtube.com/feeds/videos.xml?channel_id=UCxxxx
 *
 * The channel handle (@themysticaluniverse9493) is NOT a channel_id, so the
 * importer accepts a UC… channel id. Find yours at
 * https://www.youtube.com/account_advanced or via the page source ("channelId").
 */

export interface YoutubeVideo {
  videoId: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string;
  url: string;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

export async function fetchChannelVideos(channelId: string): Promise<YoutubeVideo[]> {
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const res = await fetch(feedUrl, {
    headers: { "User-Agent": "MysticalUniverse/1.0 (+rss-import)" },
  });
  if (!res.ok) {
    throw new Error(`YouTube feed request failed (${res.status}). Check the channel ID.`);
  }

  const xml = await res.text();
  const parsed = parser.parse(xml);
  const entries = parsed?.feed?.entry;
  if (!entries) return [];

  const list = Array.isArray(entries) ? entries : [entries];

  return list.map((entry): YoutubeVideo => {
    const videoId: string = entry["yt:videoId"] ?? "";
    const media = entry["media:group"] ?? {};
    const thumb = media["media:thumbnail"];
    const thumbnailUrl: string =
      (Array.isArray(thumb) ? thumb[0]?.["@_url"] : thumb?.["@_url"]) ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    return {
      videoId,
      title: entry.title ?? "Untitled",
      description: media["media:description"] ?? "",
      publishedAt: entry.published ?? new Date().toISOString(),
      thumbnailUrl,
      url: `https://www.youtube.com/watch?v=${videoId}`,
    };
  });
}

/**
 * Cached wrapper around {@link fetchChannelVideos} — returns the channel's
 * recent videos (or an empty list if no channel is configured / the feed is
 * unreachable). Safe to call from any Server Component; reads no cookies.
 */
export async function getRecentVideos(): Promise<YoutubeVideo[]> {
  "use cache";
  cacheLife("hours");

  const channelId = process.env.NEXT_PUBLIC_YOUTUBE_CHANNEL_ID;
  if (!channelId) return [];
  try {
    return await fetchChannelVideos(channelId);
  } catch {
    return [];
  }
}
