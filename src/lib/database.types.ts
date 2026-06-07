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
  spotlight: number;
  role: UserRole;
  pinned_post_id: string | null;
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
  meta_description: string | null;
  og_image_url: string | null;
  published_at: string | null;
  scheduled_at: string | null;
  deleted_at: string | null;
  theme: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ArticleRevision {
  id: string;
  article_id: string;
  editor_id: string | null;
  title: string;
  dek: string | null;
  body: string;
  created_at: string;
}

export interface CastMember {
  name: string;
  character: string | null;
  profile_url: string | null;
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
  // TMDB enrichment (0017) — null on manually-created titles.
  tmdb_id: number | null;
  backdrop_url: string | null;
  runtime: number | null;
  genres: string[] | null;
  tmdb_rating: number | null;
  tagline: string | null;
  top_cast: CastMember[] | null;
  tmdb_synced_at: string | null;
}

// ----- Smart-collection rules ---------------------------------------------
// Membership is derived from these rules (see lib/collection-rules.ts for the
// evaluator) and materialized into article_collections by the sort job.

export type CollectionConditionField =
  | "category"
  | "tag"
  | "title"
  | "kind"
  | "author"
  | "source"
  | "featured"
  | "has_hero"
  | "keyword"
  | "min_score"
  | "min_views"
  | "published_after"
  | "published_before"
  | "published_within_days";

export interface CollectionCondition {
  field: CollectionConditionField;
  // Value semantics depend on `field`:
  //   category / tag / title / author : string[] of ids — match ANY (tag honors `op`)
  //   kind                            : ArticleKind[]
  //   source                          : ArticleSource[]  ("manual" | "youtube")
  //   featured / has_hero             : boolean
  //   keyword                         : string (comma-separated terms; honors `op`)
  //   min_score                       : number (review_score >= value)
  //   min_views                       : number (view_count >= value)
  //   published_after/before          : ISO date string (yyyy-mm-dd)
  //   published_within_days           : number (published in the last N days)
  value: string[] | string | number | boolean;
  // Invert the condition ("does NOT match").
  negate?: boolean;
  // For `tag` and `keyword`: require ALL values vs ANY (default "any").
  op?: "any" | "all";
}

export interface CollectionRules {
  match: "all" | "any";
  conditions: CollectionCondition[];
}

export type CollectionSortMode =
  | "newest"
  | "oldest"
  | "top_score"
  | "most_viewed"
  | "title_az";

export interface Collection {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  sort_order: number;
  rules: CollectionRules | null;
  sort_mode: CollectionSortMode;
  max_items: number | null;
  created_at: string;
}

export interface CollectionOverride {
  collection_id: string;
  article_id: string;
  mode: "include" | "exclude";
  created_at: string;
}

// ----- Servers / channels (Discord-like communities) ----------------------

export type ServerRole = "owner" | "admin" | "member";
export type ChannelKind = "text" | "voice";

export interface Server {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  owner_id: string;
  is_public: boolean;
  created_at: string;
}

export interface ServerMember {
  server_id: string;
  user_id: string;
  role: ServerRole;
  joined_at: string;
  via_code: string | null;
}

export interface ChannelCategory {
  id: string;
  server_id: string;
  name: string;
  position: number;
}

export interface Channel {
  id: string;
  server_id: string;
  category_id: string | null;
  name: string;
  kind: ChannelKind;
  topic: string | null;
  position: number;
  is_private: boolean;
  title_id: string | null;
  spoiler_gated: boolean;
  created_at: string;
}

export interface ChannelMessage {
  id: string;
  channel_id: string;
  sender_id: string;
  body: string;
  image_url: string | null;
  reply_to_id: string | null;
  edited_at: string | null;
  pinned_at: string | null;
  created_at: string;
}

export interface ChannelMessageReaction {
  message_id: string;
  channel_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ServerInvite {
  code: string;
  server_id: string;
  created_by: string;
  expires_at: string | null;
  max_uses: number | null;
  uses: number;
  is_primary: boolean;
  created_at: string;
}

/** A custom, colored server role (optionally auto-unlocked by a watched title). */
export interface ServerRoleDef {
  id: string;
  server_id: string;
  name: string;
  color: string | null;
  position: number;
  unlock_title_id: string | null;
  created_at: string;
}

export interface UserList {
  id: string;
  owner_id: string;
  slug: string;
  title: string;
  description: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface Post {
  id: string;
  author_id: string;
  body: string;
  title_id: string | null;
  image_url: string | null;
  parent_id: string | null;
  repost_of: string | null;
  article_id: string | null;
  image_urls: string[] | null;
  image_alts: string[] | null;
  video_url: string | null;
  reply_scope: "everyone" | "following" | "mentioned";
  publish_at: string | null;
  link_url: string | null;
  link_title: string | null;
  link_description: string | null;
  link_image: string | null;
  like_count: number;
  reply_count: number;
  repost_count: number;
  edited: boolean;
  season: number | null;
  episode: number | null;
  created_at: string;
}

export interface PollOption {
  id: string;
  post_id: string;
  label: string;
  position: number;
  votes: number;
}

export type PollData = {
  options: PollOption[];
  total: number;
  myOption: string | null;
};

export interface WatchParty {
  id: string;
  title_id: string | null;
  host_id: string;
  name: string;
  scheduled_at: string;
  created_at: string;
}

export interface DirectMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export type PostWithContext = Post & {
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  title: Pick<TitleEntity, "id" | "slug" | "name" | "poster_url"> | null;
  article?: Pick<Article, "id" | "slug" | "title" | "hero_image_url" | "kind"> | null;
  viewer_liked: boolean;
  viewer_bookmarked?: boolean;
  poll?: PollData | null;
  reposted?: Post & {
    author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
    title: Pick<TitleEntity, "id" | "slug" | "name" | "poster_url"> | null;
  } | null;
};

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
  post_id: string | null;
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
