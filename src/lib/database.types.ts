// Hand-maintained types mirroring supabase/migrations/0001_init.sql.
// Regenerate with `supabase gen types typescript` once the CLI is linked.

export type UserRole = "reader" | "author" | "admin";
export type ArticleStatus = "draft" | "published";
export type ArticleSource = "manual" | "youtube";
export type ArticleKind = "standard" | "review" | "list";
export type TitleKind = "movie" | "tv" | "other";
export type ReactionKind = "like" | "love" | "mind_blown" | "scared" | "fire";
export type FollowTarget = "user" | "category" | "title" | "tag";
export type NotificationKind = "reply" | "mention" | "reaction" | "comment_vote" | "follow";

export interface ProfileLink {
  label: string;
  url: string;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  links: ProfileLink[];
  karma: number;
  role: UserRole;
  created_at: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  accent_color: string;
  sort_order: number;
  created_at: string;
}

export interface Tag {
  id: string;
  slug: string;
  name: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  dek: string | null;
  body: string;
  hero_image_url: string | null;
  category_id: string | null;
  author_id: string;
  status: ArticleStatus;
  source: ArticleSource;
  kind: ArticleKind;
  youtube_video_id: string | null;
  featured: boolean;
  view_count: number;
  comment_count: number;
  reading_minutes: number;
  title_id: string | null;
  review_score: number | null;
  review_verdict: string | null;
  pros: string[] | null;
  cons: string[] | null;
  where_to_watch: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TitleEntity {
  id: string;
  slug: string;
  name: string;
  kind: TitleKind;
  synopsis: string | null;
  poster_url: string | null;
  release_date: string | null;
  trailer_youtube_id: string | null;
  where_to_watch: string | null;
  created_at: string;
}

export interface Collection {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  sort_order: number;
  created_at: string;
}

export interface Comment {
  id: string;
  article_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  edited: boolean;
  hidden: boolean;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  recipient_id: string;
  actor_id: string;
  kind: NotificationKind;
  article_id: string | null;
  comment_id: string | null;
  read_at: string | null;
  created_at: string;
}

export type NotificationWithContext = Notification & {
  actor: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  article: Pick<Article, "slug" | "title"> | null;
};

export type ProfileStats = {
  followers: number;
  following: number;
  articles: number;
  comments: number;
};

// Convenience shapes for joined reads used in queries.ts
export type ArticleWithRelations = Article & {
  category: Category | null;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  tags: Tag[];
  linkedTitle?: TitleEntity | null;
};

export type CommentWithAuthor = Comment & {
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  vote_count: number;
  viewer_voted: boolean;
  replies?: CommentWithAuthor[];
};
