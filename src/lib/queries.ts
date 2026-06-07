import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/server";
import type {
  ArticleWithRelations,
  Category,
  Collection,
  Profile,
  ProfileStats,
  Tag,
  TitleEntity,
} from "@/lib/database.types";

// Cache tags — mutations call revalidateTag(...) with these to refresh content.
export const TAGS = {
  articles: "articles",
  categories: "categories",
  tags: "tags",
  titles: "titles",
  collections: "collections",
  article: (slug: string) => `article:${slug}`,
  category: (slug: string) => `category:${slug}`,
  title: (slug: string) => `title:${slug}`,
  collection: (slug: string) => `collection:${slug}`,
  authorArticles: (username: string) => `author:${username}`,
  profile: (username: string) => `profile:${username}`,
  profileById: (id: string) => `profile-id:${id}`,
} as const;

// `title_ref` aliases the titles join so it doesn't collide with the
// articles.title (headline) column; mapArticle remaps it to `title`.
export const ARTICLE_SELECT = `
  *,
  category:categories(*),
  author:profiles!articles_author_id_fkey(id, username, display_name, avatar_url),
  article_tags(tag:tags(*)),
  title_ref:titles(*)
`;

export type RawArticle = Record<string, unknown> & {
  article_tags?: { tag: Tag }[] | null;
  title_ref?: TitleEntity | null;
};

export function mapArticle(row: RawArticle): ArticleWithRelations {
  const { article_tags, title_ref, ...rest } = row;
  return {
    ...(rest as Omit<ArticleWithRelations, "tags" | "linkedTitle">),
    tags: (article_tags ?? []).map((t) => t.tag).filter(Boolean),
    linkedTitle: title_ref ?? null,
  };
}

// ----- Listing reads -------------------------------------------------------

export async function getFeaturedArticles(limit = 5): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .eq("featured", true)
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

export async function getLatestArticles(limit = 12, offset = 0): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .range(offset, offset + limit - 1);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

export async function getArticlesByCategory(
  slug: string,
  limit = 12,
  offset = 0,
): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles, TAGS.category(slug));

  const supabase = createSupabasePublicClient();
  const { data: category } = await supabase
    .from("categories")
    .select("id")
    .eq("slug", slug)
    .single();
  if (!category) return [];

  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .eq("category_id", category.id)
    .order("published_at", { ascending: false })
    .range(offset, offset + limit - 1);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

export async function getArticlesByTag(
  slug: string,
  limit = 24,
  offset = 0,
): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data: tag } = await supabase.from("tags").select("id").eq("slug", slug).single();
  if (!tag) return [];

  const { data } = await supabase
    .from("article_tags")
    .select(`article:articles(${ARTICLE_SELECT})`)
    .eq("tag_id", tag.id)
    .range(offset, offset + limit - 1);

  return (data ?? [])
    .map((row) => (row as unknown as { article: RawArticle | null }).article)
    .filter((a): a is RawArticle => Boolean(a) && (a as RawArticle).status === "published")
    .map(mapArticle);
}

export async function getArticlesByAuthor(
  username: string,
  limit = 24,
): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles, TAGS.authorArticles(username));

  const supabase = createSupabasePublicClient();
  const { data: author } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .single();
  if (!author) return [];

  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .eq("author_id", author.id)
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

// ----- Single reads --------------------------------------------------------

export async function getArticleBySlug(slug: string): Promise<ArticleWithRelations | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.article(slug));

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("slug", slug)
    .eq("status", "published")
    .single();

  return data ? mapArticle(data as RawArticle) : null;
}

/** The published article (review / breakdown) tied to a YouTube video, if any. */
export async function getArticleByYoutubeId(
  videoId: string,
): Promise<ArticleWithRelations | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("youtube_video_id", videoId)
    .eq("status", "published")
    .limit(1)
    .maybeSingle();

  return data ? mapArticle(data as RawArticle) : null;
}

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.categories);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true });
  return (data as Category[]) ?? [];
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.category(slug));

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("categories").select("*").eq("slug", slug).single();
  return (data as Category) ?? null;
}

export async function searchArticles(
  query: string,
  opts: { limit?: number; categorySlug?: string; sort?: "relevance" | "new" } = {},
): Promise<ArticleWithRelations[]> {
  // Not cached — depends on a runtime query string.
  const { limit = 20, categorySlug, sort = "relevance" } = opts;
  const supabase = createSupabasePublicClient();
  const term = query.trim();
  if (!term) return [];

  let q = supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published");

  // Full-text search over the generated `fts` tsvector (title + dek + body),
  // ranked by Postgres. Falls back to ILIKE if the column isn't present yet.
  q = q.textSearch("fts", term, { type: "websearch", config: "english" });

  if (categorySlug) {
    const { data: cat } = await supabase
      .from("categories")
      .select("id")
      .eq("slug", categorySlug)
      .single();
    if (cat) q = q.eq("category_id", cat.id);
  }

  if (sort === "new") q = q.order("published_at", { ascending: false });

  const { data, error } = await q.limit(limit);

  // Graceful fallback before the FTS migration has been applied.
  if (error) {
    const { data: fbData } = await supabase
      .from("articles")
      .select(ARTICLE_SELECT)
      .eq("status", "published")
      .or(`title.ilike.%${term}%,dek.ilike.%${term}%`)
      .order("published_at", { ascending: false })
      .limit(limit);
    return (fbData ?? []).map((r) => mapArticle(r as RawArticle));
  }

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

// ----- Trending / related --------------------------------------------------

export async function getTrendingArticles(limit = 5, windowDays = 7): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();

  // Rank by views within the recent window (from the per-day rollup). The RPC
  // returns bare article rows, so we re-fetch with relations preserving order.
  const { data: ranked, error } = await supabase.rpc("trending_articles", {
    window_days: windowDays,
    max_rows: limit,
  });

  if (!error && ranked && ranked.length > 0) {
    const ids = (ranked as { id: string }[]).map((r) => r.id);
    const { data } = await supabase.from("articles").select(ARTICLE_SELECT).in("id", ids);
    const byId = new Map((data ?? []).map((r) => [(r as { id: string }).id, r]));
    return ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((r) => mapArticle(r as RawArticle));
  }

  // Fallback (no recent view data yet): all-time view_count.
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .order("view_count", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

// ----- Profiles (public identity) ------------------------------------------

export async function getPublicProfile(username: string): Promise<Profile | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.profile(username));

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("profiles").select("*").eq("username", username).single();
  return (data as Profile) ?? null;
}

export async function getProfileStats(profileId: string, username: string): Promise<ProfileStats> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.profileById(profileId), TAGS.profile(username));

  const supabase = createSupabasePublicClient();
  const [followers, following, articles, comments] = await Promise.all([
    supabase
      .from("follows")
      .select("*", { count: "exact", head: true })
      .eq("target_type", "user")
      .eq("target_id", profileId),
    supabase
      .from("follows")
      .select("*", { count: "exact", head: true })
      .eq("follower_id", profileId),
    supabase
      .from("articles")
      .select("*", { count: "exact", head: true })
      .eq("author_id", profileId)
      .eq("status", "published"),
    supabase
      .from("comments")
      .select("*", { count: "exact", head: true })
      .eq("author_id", profileId)
      .eq("hidden", false),
  ]);

  return {
    followers: followers.count ?? 0,
    following: following.count ?? 0,
    articles: articles.count ?? 0,
    comments: comments.count ?? 0,
  };
}

export type AuthoredComment = {
  id: string;
  body: string;
  created_at: string;
  article: { slug: string; title: string } | null;
};

export async function getCommentsByAuthor(
  profileId: string,
  username: string,
  limit = 15,
): Promise<AuthoredComment[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.profileById(profileId), TAGS.profile(username));

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("comments")
    .select("id, body, created_at, article:articles(slug, title)")
    .eq("author_id", profileId)
    .eq("hidden", false)
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((row) => {
    const r = row as unknown as {
      id: string;
      body: string;
      created_at: string;
      article: { slug: string; title: string } | { slug: string; title: string }[] | null;
    };
    const article = Array.isArray(r.article) ? (r.article[0] ?? null) : r.article;
    return { id: r.id, body: r.body, created_at: r.created_at, article };
  });
}

/** Authors + admins, for the studio author-assignment dropdown. */
export async function getStaffProfiles(): Promise<Pick<Profile, "id" | "display_name">[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("role", ["author", "admin"])
    .order("display_name");
  return (data as Pick<Profile, "id" | "display_name">[]) ?? [];
}

export async function getTopProfiles(limit = 20): Promise<Profile[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .order("spotlight", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(limit);
  return (data as Profile[]) ?? [];
}

export async function getRelatedArticles(
  slug: string,
  categoryId: string | null,
  limit = 3,
): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  let q = supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .neq("slug", slug);
  if (categoryId) q = q.eq("category_id", categoryId);

  const { data } = await q.order("published_at", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

// ----- Feeds / sitemap -----------------------------------------------------

export async function getAllPublishedArticles(limit = 1000): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

export async function getTagBySlug(slug: string): Promise<Tag | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.tags);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("tags").select("*").eq("slug", slug).single();
  return (data as Tag) ?? null;
}

export async function getAllTags(): Promise<Tag[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.tags);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("tags").select("*").order("name");
  return (data as Tag[]) ?? [];
}

export async function getPublishedAuthorUsernames(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select("author:profiles(username)")
    .eq("status", "published");

  const set = new Set<string>();
  for (const row of (data ?? []) as unknown as { author: { username: string } | null }[]) {
    if (row.author?.username) set.add(row.author.username);
  }
  return [...set];
}

// ----- Titles (movie/show entities) ---------------------------------------

export async function getTitles(): Promise<TitleEntity[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.titles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("titles").select("*").order("name");
  return (data as TitleEntity[]) ?? [];
}

export async function getTitleBySlug(slug: string): Promise<TitleEntity | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.title(slug));

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("titles").select("*").eq("slug", slug).single();
  return (data as TitleEntity) ?? null;
}

/** Fetch a single title by id (used by Title Channels' header). */
export async function getTitleById(id: string): Promise<TitleEntity | null> {
  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("titles").select("*").eq("id", id).maybeSingle();
  return (data as TitleEntity) ?? null;
}

/** "More like this" — other titles of the same kind. */
export async function getSimilarTitles(
  kind: string,
  excludeId: string,
  limit = 6,
): Promise<TitleEntity[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.titles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("titles")
    .select("*")
    .eq("kind", kind)
    .neq("id", excludeId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data as TitleEntity[]) ?? [];
}

export async function getArticlesByTitle(titleId: string, limit = 30): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .eq("title_id", titleId)
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

// ----- Collections (StoryHubs) ---------------------------------------------

export async function getCollections(): Promise<Collection[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.collections);

  const supabase = createSupabasePublicClient();
  const { data } = await supabase
    .from("collections")
    .select("*")
    .order("sort_order", { ascending: true });
  return (data as Collection[]) ?? [];
}

export async function getCollectionBySlug(slug: string): Promise<Collection | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.collection(slug));

  const supabase = createSupabasePublicClient();
  const { data } = await supabase.from("collections").select("*").eq("slug", slug).single();
  return (data as Collection) ?? null;
}

export async function getArticlesByCollection(
  slug: string,
  limit = 40,
): Promise<ArticleWithRelations[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles, TAGS.collection(slug));

  const supabase = createSupabasePublicClient();
  const { data: collection } = await supabase
    .from("collections")
    .select("id")
    .eq("slug", slug)
    .single();
  if (!collection) return [];

  const { data } = await supabase
    .from("article_collections")
    .select(`position, article:articles(${ARTICLE_SELECT})`)
    .eq("collection_id", collection.id)
    .order("position", { ascending: true })
    .limit(limit);

  return (data ?? [])
    .map((row) => (row as unknown as { article: RawArticle | null }).article)
    .filter((a): a is RawArticle => Boolean(a) && (a as RawArticle).status === "published")
    .map(mapArticle);
}

// ----- Prev / next navigation ----------------------------------------------

export async function getAdjacentArticles(
  publishedAt: string,
): Promise<{ prev: ArticleWithRelations | null; next: ArticleWithRelations | null }> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.articles);

  const supabase = createSupabasePublicClient();
  // "prev" = the next-older story, "next" = the next-newer story.
  const [{ data: olderRows }, { data: newerRows }] = await Promise.all([
    supabase
      .from("articles")
      .select(ARTICLE_SELECT)
      .eq("status", "published")
      .lt("published_at", publishedAt)
      .order("published_at", { ascending: false })
      .limit(1),
    supabase
      .from("articles")
      .select(ARTICLE_SELECT)
      .eq("status", "published")
      .gt("published_at", publishedAt)
      .order("published_at", { ascending: true })
      .limit(1),
  ]);

  return {
    prev: olderRows?.[0] ? mapArticle(olderRows[0] as RawArticle) : null,
    next: newerRows?.[0] ? mapArticle(newerRows[0] as RawArticle) : null,
  };
}
