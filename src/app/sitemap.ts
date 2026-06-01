import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import {
  getAllPublishedArticles,
  getCategories,
  getAllTags,
  getPublishedAuthorUsernames,
} from "@/lib/queries";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, categories, tags, authors] = await Promise.all([
    getAllPublishedArticles(),
    getCategories(),
    getAllTags(),
    getPublishedAuthorUsernames(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/search`, changeFrequency: "weekly", priority: 0.3 },
  ];

  const articleRoutes: MetadataRoute.Sitemap = articles.map((a) => ({
    url: `${SITE_URL}/article/${a.slug}`,
    lastModified: a.updated_at ?? a.published_at ?? undefined,
    changeFrequency: "weekly",
    priority: 0.8,
    images: a.hero_image_url ? [a.hero_image_url] : undefined,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${SITE_URL}/category/${c.slug}`,
    changeFrequency: "daily",
    priority: 0.6,
  }));

  const tagRoutes: MetadataRoute.Sitemap = tags.map((t) => ({
    url: `${SITE_URL}/tag/${t.slug}`,
    changeFrequency: "weekly",
    priority: 0.4,
  }));

  const authorRoutes: MetadataRoute.Sitemap = authors.map((username) => ({
    url: `${SITE_URL}/author/${username}`,
    changeFrequency: "weekly",
    priority: 0.4,
  }));

  return [...staticRoutes, ...articleRoutes, ...categoryRoutes, ...tagRoutes, ...authorRoutes];
}
