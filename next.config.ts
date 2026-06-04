import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root (a stray lockfile in the parent dir otherwise
  // makes Turbopack guess the wrong root).
  turbopack: { root: __dirname },
  // Cache Components powers `use cache`, cacheLife/cacheTag, and the
  // `unstable_instant` instant-navigation model used across the public site.
  cacheComponents: true,
  experimental: {
    instantNavigationDevToolsToggle: true,
  },
  images: {
    remotePatterns: [
      // YouTube video thumbnails (RSS import + embeds). The feed serves
      // thumbnails from i.ytimg.com and the numbered i1–i4.ytimg.com CDNs.
      { protocol: "https", hostname: "*.ytimg.com" },
      { protocol: "https", hostname: "img.youtube.com" },
      // Supabase Storage (any project ref)
      { protocol: "https", hostname: "*.supabase.co" },
      // Placeholder imagery used by the seed script / demo content
      { protocol: "https", hostname: "picsum.photos" },
      // TMDB posters + backdrops
      { protocol: "https", hostname: "image.tmdb.org" },
    ],
  },
};

export default nextConfig;
