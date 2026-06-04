import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ARTICLE_SELECT, mapArticle, type RawArticle } from "@/lib/queries";
import { LIVE_WINDOW_MS } from "@/lib/party-status";
import type {
  ArticleWithRelations,
  FollowTarget,
  NotificationWithContext,
  Post,
  PostWithContext,
  Profile,
  ReactionKind,
  TitleEntity,
  UserList,
} from "@/lib/database.types";

// ----- Posts (the status / feed layer) ------------------------------------

// Flat select — no self-referential embed (PostgREST rejects the nested
// posts→posts join, which silently emptied the whole feed). The reposted
// original is hydrated in a separate batched query (see attachReposts).
const POST_SELECT = `
  *,
  author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url),
  title:titles(id, slug, name, poster_url),
  article:articles!posts_article_id_fkey(id, slug, title, hero_image_url, kind)
`;

type Maybe<T> = T | T[] | null | undefined;
function one<T>(x: Maybe<T>): T | null {
  return Array.isArray(x) ? x[0] ?? null : x ?? null;
}

function mapPost(row: Record<string, unknown>, liked: Set<string>): PostWithContext {
  const { author, title, article, ...rest } = row as Record<string, unknown>;
  return {
    ...(rest as unknown as Post),
    author: one(author as Maybe<PostWithContext["author"]>)!,
    title: one(title as Maybe<NonNullable<PostWithContext["title"]>>),
    article: one(article as Maybe<NonNullable<PostWithContext["article"]>>),
    viewer_liked: liked.has((rest as { id: string }).id),
    reposted: null,
  };
}

/** Fetch + attach the original post for any reposts/quotes in the list. */
async function attachReposts(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  posts: PostWithContext[],
): Promise<void> {
  const ids = [...new Set(posts.map((p) => p.repost_of).filter((x): x is string => Boolean(x)))];
  if (ids.length === 0) return;
  const { data } = await supabase.from("posts").select(POST_SELECT).in("id", ids);
  const byId = new Map<string, PostWithContext["reposted"]>();
  for (const r of (data ?? []) as Record<string, unknown>[]) {
    const { author, title, ...rest } = r;
    byId.set((rest as { id: string }).id, {
      ...(rest as unknown as Post),
      author: one(author as Maybe<PostWithContext["author"]>)!,
      title: one(title as Maybe<NonNullable<PostWithContext["title"]>>),
    });
  }
  for (const p of posts) if (p.repost_of) p.reposted = byId.get(p.repost_of) ?? null;
}

/** Hydrate a batch of posts with reposted originals + poll data. */
async function hydrate(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  posts: PostWithContext[],
  viewerId: string | null,
): Promise<void> {
  await Promise.all([attachReposts(supabase, posts), attachPolls(supabase, posts, viewerId)]);
}

/** Attach poll data (options + tallies + viewer's vote) to posts that have one. */
async function attachPolls(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  posts: PostWithContext[],
  viewerId: string | null,
): Promise<void> {
  const ids = posts.map((p) => p.id);
  if (ids.length === 0) return;
  const { data: opts } = await supabase
    .from("poll_options")
    .select("id, post_id, label, position")
    .in("post_id", ids)
    .order("position", { ascending: true });
  if (!opts || opts.length === 0) return;

  const { data: votes } = await supabase
    .from("poll_votes")
    .select("post_id, option_id, user_id")
    .in("post_id", ids);

  const byPost = new Map<string, { id: string; post_id: string; label: string; position: number; votes: number }[]>();
  for (const o of opts as { id: string; post_id: string; label: string; position: number }[]) {
    const list = byPost.get(o.post_id) ?? [];
    list.push({ ...o, votes: 0 });
    byPost.set(o.post_id, list);
  }
  const total = new Map<string, number>();
  const mine = new Map<string, string>();
  for (const v of (votes ?? []) as { post_id: string; option_id: string; user_id: string }[]) {
    total.set(v.post_id, (total.get(v.post_id) ?? 0) + 1);
    const opt = byPost.get(v.post_id)?.find((x) => x.id === v.option_id);
    if (opt) opt.votes += 1;
    if (viewerId && v.user_id === viewerId) mine.set(v.post_id, v.option_id);
  }
  for (const p of posts) {
    const options = byPost.get(p.id);
    if (options) p.poll = { options, total: total.get(p.id) ?? 0, myOption: mine.get(p.id) ?? null };
  }
}

/** Which of these post ids the viewer has liked. */
async function likedSet(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  viewerId: string | null,
  ids: string[],
): Promise<Set<string>> {
  if (!viewerId || ids.length === 0) return new Set();
  const { data } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("user_id", viewerId)
    .in("post_id", ids);
  return new Set((data ?? []).map((r) => (r as { post_id: string }).post_id));
}

export async function getPostById(id: string, viewerId: string | null): Promise<PostWithContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("posts").select(POST_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  const liked = await likedSet(supabase, viewerId, [id]);
  const post = mapPost(data as Record<string, unknown>, liked);
  await hydrate(supabase, [post], viewerId);
  return post;
}

export async function getReplies(
  parentId: string,
  viewerId: string | null,
  limit = 50,
): Promise<PostWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .eq("parent_id", parentId)
    .order("created_at", { ascending: true })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
  const posts = rows.map((r) => mapPost(r, liked));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

export async function getUserPosts(
  authorId: string,
  viewerId: string | null,
  limit = 30,
): Promise<PostWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .eq("author_id", authorId)
    .is("parent_id", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
  const posts = rows.map((r) => mapPost(r, liked));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

export type OwnArticle = {
  id: string;
  slug: string;
  title: string;
  status: string;
  kind: string;
  updated_at: string;
};

/** All of the current user's own articles (any status, excludes trashed). */
export async function getOwnArticles(userId: string): Promise<OwnArticle[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("articles")
    .select("id, slug, title, status, kind, updated_at")
    .eq("author_id", userId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  return (data ?? []) as OwnArticle[];
}

export async function getUserReplies(
  authorId: string,
  viewerId: string | null,
  limit = 30,
): Promise<PostWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .eq("author_id", authorId)
    .not("parent_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
  const posts = rows.map((r) => mapPost(r, liked));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

export async function getUserMedia(
  authorId: string,
  viewerId: string | null,
  limit = 30,
): Promise<PostWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .eq("author_id", authorId)
    .not("image_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
  const posts = rows.map((r) => mapPost(r, liked));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

export async function getUserLikedPosts(
  userId: string,
  viewerId: string | null,
  limit = 30,
): Promise<PostWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data: likes } = await supabase
    .from("post_likes")
    .select("post_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  const ids = (likes ?? []).map((r) => (r as { post_id: string }).post_id);
  if (ids.length === 0) return [];
  const { data } = await supabase.from("posts").select(POST_SELECT).in("id", ids);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, ids);
  const byId = new Map(rows.map((r) => [(r as { id: string }).id, mapPost(r, liked)]));
  const posts = ids.map((id) => byId.get(id)).filter((p): p is PostWithContext => Boolean(p));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

export async function getTitlePosts(
  titleId: string,
  viewerId: string | null,
  limit = 30,
): Promise<PostWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .eq("title_id", titleId)
    .is("parent_id", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
  const posts = rows.map((r) => mapPost(r, liked));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

export type TrendingTitle = {
  id: string;
  slug: string;
  name: string;
  poster_url: string | null;
  count: number;
};

/** Most-discussed titles by recent post volume (last ~2 weeks). */
export async function getTrendingTitles(limit = 6): Promise<TrendingTitle[]> {
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const now = new Date().toISOString();
  const { data } = await supabase
    .from("posts")
    .select("title_id, title:titles(id, slug, name, poster_url)")
    .not("title_id", "is", null)
    .gte("created_at", since)
    .lte("created_at", now)
    .order("created_at", { ascending: false })
    .limit(500);

  const tally = new Map<string, TrendingTitle>();
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const t = one(row.title as Maybe<{ id: string; slug: string; name: string; poster_url: string | null }>);
    if (!t) continue;
    const existing = tally.get(t.id);
    if (existing) existing.count += 1;
    else tally.set(t.id, { ...t, count: 1 });
  }
  return [...tally.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

// ----- Watch parties --------------------------------------------------------

export type PartyCard = {
  id: string;
  name: string;
  scheduled_at: string;
  host: Pick<Profile, "username" | "display_name" | "avatar_url"> | null;
  title: Pick<TitleEntity, "slug" | "name" | "poster_url"> | null;
  attendee_count: number;
};

const PARTY_SELECT =
  "id, name, scheduled_at, host:profiles(username, display_name, avatar_url), title:titles(slug, name, poster_url)";

/** RSVP counts per party id. Resilient: returns an empty map if the table is absent. */
async function attendeeCounts(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  ids: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const { data, error } = await supabase
    .from("watch_party_attendees")
    .select("party_id")
    .in("party_id", ids);
  if (error) return counts;
  for (const r of (data ?? []) as { party_id: string }[]) {
    counts.set(r.party_id, (counts.get(r.party_id) ?? 0) + 1);
  }
  return counts;
}

function mapPartyCard(r: Record<string, unknown>, count: number): PartyCard {
  return {
    id: r.id as string,
    name: r.name as string,
    scheduled_at: r.scheduled_at as string,
    host: one(r.host as Maybe<NonNullable<PartyCard["host"]>>),
    title: one(r.title as Maybe<NonNullable<PartyCard["title"]>>),
    attendee_count: count,
  };
}

/** Live + upcoming parties (start time within the live window or in the future), soonest first. */
export async function getUpcomingParties(limit = 30): Promise<PartyCard[]> {
  const supabase = await createSupabaseServerClient();
  const cutoff = new Date(Date.now() - LIVE_WINDOW_MS).toISOString();
  const { data } = await supabase
    .from("watch_parties")
    .select(PARTY_SELECT)
    .gte("scheduled_at", cutoff)
    .order("scheduled_at", { ascending: true })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const counts = await attendeeCounts(supabase, rows.map((r) => r.id as string));
  return rows.map((r) => mapPartyCard(r, counts.get(r.id as string) ?? 0));
}

/** Finished parties (start time older than the live window), most recent first. */
export async function getPastParties(limit = 20): Promise<PartyCard[]> {
  const supabase = await createSupabaseServerClient();
  const cutoff = new Date(Date.now() - LIVE_WINDOW_MS).toISOString();
  const { data } = await supabase
    .from("watch_parties")
    .select(PARTY_SELECT)
    .lt("scheduled_at", cutoff)
    .order("scheduled_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const counts = await attendeeCounts(supabase, rows.map((r) => r.id as string));
  return rows.map((r) => mapPartyCard(r, counts.get(r.id as string) ?? 0));
}

export type PartyDetail = PartyCard & {
  host_id: string;
  title_id: string | null;
  description: string | null;
  attendees: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">[];
  viewer_rsvp: boolean;
};

export async function getPartyDetail(id: string, viewerId: string | null): Promise<PartyDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("watch_parties")
    .select(`${PARTY_SELECT}, host_id, title_id, description`)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const r = data as Record<string, unknown>;

  // Attendees (resilient if the table isn't migrated yet).
  let attendees: PartyDetail["attendees"] = [];
  const { data: att } = await supabase
    .from("watch_party_attendees")
    .select("user:profiles(id, username, display_name, avatar_url)")
    .eq("party_id", id)
    .order("created_at", { ascending: true })
    .limit(100);
  if (att) {
    attendees = (att as Record<string, unknown>[])
      .map((a) => one(a.user as Maybe<PartyDetail["attendees"][number]>))
      .filter((u): u is PartyDetail["attendees"][number] => Boolean(u));
  }

  return {
    ...mapPartyCard(r, attendees.length),
    host_id: r.host_id as string,
    title_id: (r.title_id as string) ?? null,
    description: (r.description as string) ?? null,
    attendees,
    viewer_rsvp: viewerId ? attendees.some((a) => a.id === viewerId) : false,
  };
}

/** Back-compat lightweight fetch (metadata only) used by generateMetadata. */
export async function getParty(id: string): Promise<PartyCard | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("watch_parties").select(PARTY_SELECT).eq("id", id).maybeSingle();
  if (!data) return null;
  return mapPartyCard(data as Record<string, unknown>, 0);
}

export type PartyMessage = {
  id: string;
  body: string;
  created_at: string;
  user: Pick<Profile, "username" | "display_name" | "avatar_url"> | null;
};

const PARTY_MSG_SELECT = "id, body, created_at, user:profiles(username, display_name, avatar_url)";

function mapPartyMessage(r: Record<string, unknown>): PartyMessage {
  return {
    id: r.id as string,
    body: r.body as string,
    created_at: r.created_at as string,
    user: one(r.user as Maybe<NonNullable<PartyMessage["user"]>>),
  };
}

export async function getPartyMessages(partyId: string, limit = 200): Promise<PartyMessage[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("watch_party_messages")
    .select(PARTY_MSG_SELECT)
    .eq("party_id", partyId)
    .order("created_at", { ascending: true })
    .limit(limit);
  return ((data ?? []) as Record<string, unknown>[]).map(mapPartyMessage);
}

/** Hydrated messages newer than `afterIso` — lets the live chat append without a full reload. */
export async function getPartyMessagesSince(partyId: string, afterIso: string): Promise<PartyMessage[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("watch_party_messages")
    .select(PARTY_MSG_SELECT)
    .eq("party_id", partyId)
    .gt("created_at", afterIso)
    .order("created_at", { ascending: true })
    .limit(100);
  return ((data ?? []) as Record<string, unknown>[]).map(mapPartyMessage);
}

/** Year-in-review numbers for a user. */
export async function getWrappedStats(userId: string): Promise<{
  ratings: number;
  avgScore: number | null;
  watched: number;
  posts: number;
  topTitle: { slug: string; name: string; score: number } | null;
}> {
  const supabase = await createSupabaseServerClient();
  const [{ data: ratings }, { count: watched }, { count: posts }] = await Promise.all([
    supabase.from("title_ratings").select("score, title:titles(slug, name)").eq("user_id", userId),
    supabase.from("title_watch").select("*", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("posts").select("*", { count: "exact", head: true }).eq("author_id", userId),
  ]);
  const rows = (ratings ?? []) as Record<string, unknown>[];
  const scores = rows.map((r) => Number(r.score));
  const avg = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  let topTitle: { slug: string; name: string; score: number } | null = null;
  for (const r of rows) {
    const t = one(r.title as Maybe<{ slug: string; name: string }>);
    const s = Number(r.score);
    if (t && (!topTitle || s > topTitle.score)) topTitle = { slug: t.slug, name: t.name, score: s };
  }
  return { ratings: scores.length, avgScore: avg, watched: watched ?? 0, posts: posts ?? 0, topTitle };
}

// ----- Direct messages ------------------------------------------------------

export type ConversationSummary = {
  id: string;
  other: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null;
  lastMessage: string | null;
  updatedAt: string;
};

export async function getConversations(userId: string): Promise<ConversationSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data: parts } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", userId);
  const convIds = (parts ?? []).map((r) => (r as { conversation_id: string }).conversation_id);
  if (convIds.length === 0) return [];

  const [{ data: convs }, { data: others }, { data: msgs }] = await Promise.all([
    supabase.from("conversations").select("id, updated_at").in("id", convIds).order("updated_at", { ascending: false }),
    supabase
      .from("conversation_participants")
      .select("conversation_id, user:profiles(id, username, display_name, avatar_url)")
      .in("conversation_id", convIds)
      .neq("user_id", userId),
    supabase
      .from("messages")
      .select("conversation_id, body, created_at")
      .in("conversation_id", convIds)
      .order("created_at", { ascending: false }),
  ]);

  const otherBy = new Map<string, ConversationSummary["other"]>();
  for (const o of (others ?? []) as Record<string, unknown>[]) {
    otherBy.set(o.conversation_id as string, one(o.user as Maybe<NonNullable<ConversationSummary["other"]>>));
  }
  const lastBy = new Map<string, string>();
  for (const m of (msgs ?? []) as { conversation_id: string; body: string }[]) {
    if (!lastBy.has(m.conversation_id)) lastBy.set(m.conversation_id, m.body);
  }

  return ((convs ?? []) as { id: string; updated_at: string }[]).map((c) => ({
    id: c.id,
    other: otherBy.get(c.id) ?? null,
    lastMessage: lastBy.get(c.id) ?? null,
    updatedAt: c.updated_at,
  }));
}

export async function getConversation(
  id: string,
  userId: string,
): Promise<{ other: ConversationSummary["other"]; messages: { id: string; sender_id: string; body: string; created_at: string }[] } | null> {
  const supabase = await createSupabaseServerClient();
  const { data: parts } = await supabase
    .from("conversation_participants")
    .select("user_id, user:profiles(id, username, display_name, avatar_url)")
    .eq("conversation_id", id);
  const rows = (parts ?? []) as Record<string, unknown>[];
  if (!rows.some((r) => r.user_id === userId)) return null; // not a member (RLS also blocks)
  const otherRow = rows.find((r) => r.user_id !== userId);
  const other = otherRow ? one(otherRow.user as Maybe<NonNullable<ConversationSummary["other"]>>) : null;

  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true });
  return { other, messages: (messages ?? []) as { id: string; sender_id: string; body: string; created_at: string }[] };
}

export type ProfileCard = Pick<Profile, "id" | "username" | "display_name" | "avatar_url" | "bio">;

export async function searchProfiles(query: string, limit = 20): Promise<ProfileCard[]> {
  const term = query.trim();
  if (!term) return [];
  const supabase = await createSupabaseServerClient();
  const safe = term.replace(/[%,]/g, " ");
  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio")
    .or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`)
    .limit(limit);
  return (data ?? []) as ProfileCard[];
}

export async function searchPosts(
  query: string,
  viewerId: string | null,
  limit = 30,
): Promise<PostWithContext[]> {
  const term = query.trim();
  if (!term) return [];
  const supabase = await createSupabaseServerClient();
  const safe = term.replace(/[%,]/g, " ");
  const { data } = await supabase
    .from("posts")
    .select(POST_SELECT)
    .ilike("body", `%${safe}%`)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = (data ?? []) as Record<string, unknown>[];
  const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
  const posts = rows.map((r) => mapPost(r, liked));
  await hydrate(supabase, posts, viewerId);
  return posts;
}

/** Suggested people to follow: highest-spotlight profiles the viewer doesn't follow yet. */
export async function getSuggestedProfiles(viewerId: string | null, limit = 5): Promise<ProfileCard[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio")
    .order("spotlight", { ascending: false })
    .limit(limit + 20);
  let list = (data ?? []) as ProfileCard[];
  if (viewerId) {
    const { data: f } = await supabase
      .from("follows")
      .select("target_id")
      .eq("follower_id", viewerId)
      .eq("target_type", "user");
    const following = new Set((f ?? []).map((r) => (r as { target_id: string }).target_id));
    list = list.filter((p) => p.id !== viewerId && !following.has(p.id));
  }
  return list.slice(0, limit);
}

// ----- The home feed (posts + activity + editorial, merged) ----------------

export type ActivityKind = "rated" | "watched" | "listed";
export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  actor: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
  title?: Pick<TitleEntity, "slug" | "name" | "poster_url"> | null;
  score?: number;
  listTitle?: string;
  listId?: string;
  created_at: string;
};

export type FeedItem =
  | { type: "post"; at: string; post: PostWithContext }
  | { type: "article"; at: string; article: ArticleWithRelations }
  | { type: "activity"; at: string; activity: ActivityItem };

export async function getHomeFeed(
  viewerId: string | null,
  tab: "following" | "foryou",
  limit = 40,
  before?: string,
): Promise<FeedItem[]> {
  const supabase = await createSupabaseServerClient();

  // "For You" first page is *ranked* for signed-in viewers (see rankForYou).
  // Load-more pages (before set) fall through to the chronological tail below,
  // so infinite scroll keeps working without a cursor table.
  if (tab === "foryou" && viewerId && !before) {
    return rankForYou(supabase, viewerId, limit);
  }

  const items: FeedItem[] = [];
  // On "load more" (before set) we paginate posts only — articles + activity
  // are mixed in on the first page so the merge stays cheap and stable.
  const firstPage = !before;
  const nowIso = new Date().toISOString();
  const blocked = viewerId ? await hiddenUserIds(supabase, viewerId) : new Set<string>();

  if (tab === "foryou" || !viewerId) {
    let pq = supabase
      .from("posts")
      .select(POST_SELECT)
      .is("parent_id", null)
      .lte("created_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (before) pq = pq.lt("created_at", before);
    const [{ data: posts }, articles] = await Promise.all([
      pq,
      firstPage ? getLatestPublished(supabase, limit) : Promise.resolve([]),
    ]);
    const rows = (posts ?? []) as Record<string, unknown>[];
    const liked = await likedSet(supabase, viewerId, rows.map((r) => (r as { id: string }).id));
    for (const r of rows) {
      const post = mapPost(r, liked);
      if (blocked.has(post.author_id)) continue;
      items.push({ type: "post", at: post.created_at, post });
    }
    for (const a of articles) items.push({ type: "article", at: a.published_at ?? a.created_at, article: a });
  } else {
    const { data: follows } = await supabase
      .from("follows")
      .select("target_type, target_id")
      .eq("follower_id", viewerId);
    const rows = (follows ?? []) as { target_type: FollowTarget; target_id: string }[];
    const userIds = rows.filter((r) => r.target_type === "user").map((r) => r.target_id);
    const authorIds = [...new Set([viewerId, ...userIds])];

    let pq = supabase
      .from("posts")
      .select(POST_SELECT)
      .in("author_id", authorIds)
      .is("parent_id", null)
      .lte("created_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (before) pq = pq.lt("created_at", before);
    const [{ data: posts }, articles, activity] = await Promise.all([
      pq,
      firstPage ? getFollowingFeed(viewerId, limit) : Promise.resolve([]),
      firstPage ? getFollowedActivity(supabase, userIds, limit) : Promise.resolve([]),
    ]);
    const postRows = (posts ?? []) as Record<string, unknown>[];
    const liked = await likedSet(supabase, viewerId, postRows.map((r) => (r as { id: string }).id));
    for (const r of postRows) {
      const post = mapPost(r, liked);
      if (blocked.has(post.author_id)) continue;
      items.push({ type: "post", at: post.created_at, post });
    }
    for (const a of articles) items.push({ type: "article", at: a.published_at ?? a.created_at, article: a });
    for (const act of activity) items.push({ type: "activity", at: act.created_at, activity: act });
  }

  const sliced = items.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, limit);
  await hydrate(
    supabase,
    sliced.filter((i): i is Extract<FeedItem, { type: "post" }> => i.type === "post").map((i) => i.post),
    viewerId,
  );
  return sliced;
}

/**
 * Ranked "For You": scores a pool of recent posts (+ a few fresh articles) by
 * recency, engagement, author spotlight, and the viewer's affinity (people +
 * titles they follow/watch/rate). No new tables — every signal is read live.
 * Tunable weights live in WEIGHTS.
 */
const FORYOU_CANDIDATES = 200;
const FORYOU_RECENCY_HALFLIFE_H = 24;
const WEIGHTS = { recency: 2.0, engagement: 1.0, spotlight: 0.5, followAuthor: 1.5, titleAffinity: 1.2, articleBase: 0.3 };

async function rankForYou(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  viewerId: string,
  limit: number,
): Promise<FeedItem[]> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const recency = (iso: string) => 1 / (1 + (now - new Date(iso).getTime()) / 3600000 / FORYOU_RECENCY_HALFLIFE_H);

  // Candidate pool + viewer affinity signals, in parallel.
  const [{ data: postData }, articles, blocked, { data: follows }, { data: watched }, { data: rated }] =
    await Promise.all([
      supabase
        .from("posts")
        .select(POST_SELECT)
        .is("parent_id", null)
        .lte("created_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(FORYOU_CANDIDATES),
      getLatestPublished(supabase, 10),
      hiddenUserIds(supabase, viewerId),
      supabase.from("follows").select("target_type, target_id").eq("follower_id", viewerId),
      supabase.from("title_watch").select("title_id").eq("user_id", viewerId),
      supabase.from("title_ratings").select("title_id").eq("user_id", viewerId),
    ]);

  const followRows = (follows ?? []) as { target_type: FollowTarget; target_id: string }[];
  const followedUsers = new Set(followRows.filter((r) => r.target_type === "user").map((r) => r.target_id));
  const affinityTitles = new Set<string>([
    ...followRows.filter((r) => r.target_type === "title").map((r) => r.target_id),
    ...((watched ?? []) as { title_id: string }[]).map((r) => r.title_id),
    ...((rated ?? []) as { title_id: string }[]).map((r) => r.title_id),
  ]);

  const rows = (postData ?? []) as Record<string, unknown>[];

  // Author spotlight (reputation) for everyone in the pool.
  const authorIds = [...new Set(rows.map((r) => r.author_id as string))];
  const spotlight = new Map<string, number>();
  if (authorIds.length) {
    const { data: profs } = await supabase.from("profiles").select("id, spotlight").in("id", authorIds);
    for (const p of (profs ?? []) as { id: string; spotlight: number }[]) spotlight.set(p.id, p.spotlight ?? 0);
  }

  const liked = await likedSet(supabase, viewerId, rows.map((r) => r.id as string));

  type Scored = { item: FeedItem; score: number };
  const scored: Scored[] = [];

  for (const r of rows) {
    const post = mapPost(r, liked);
    if (blocked.has(post.author_id) || post.author_id === viewerId) continue; // skip hidden + your own
    const engagement = post.like_count + 2 * post.reply_count + 1.5 * post.repost_count;
    const score =
      WEIGHTS.recency * recency(post.created_at) +
      WEIGHTS.engagement * Math.log1p(engagement) +
      WEIGHTS.spotlight * Math.log1p(spotlight.get(post.author_id) ?? 0) +
      (followedUsers.has(post.author_id) ? WEIGHTS.followAuthor : 0) +
      (post.title_id && affinityTitles.has(post.title_id) ? WEIGHTS.titleAffinity : 0);
    scored.push({ item: { type: "post", at: post.created_at, post }, score });
  }

  for (const a of articles) {
    const at = a.published_at ?? a.created_at;
    const score = WEIGHTS.recency * recency(at) + 0.8 * Math.log1p(a.view_count ?? 0) + WEIGHTS.articleBase;
    scored.push({ item: { type: "article", at, article: a }, score });
  }

  scored.sort((x, y) => y.score - x.score);
  const top = scored.slice(0, limit).map((s) => s.item);

  await hydrate(
    supabase,
    top.filter((i): i is Extract<FeedItem, { type: "post" }> => i.type === "post").map((i) => i.post),
    viewerId,
  );
  return top;
}

/** Ids the viewer has blocked or muted — filtered out of feeds. */
async function hiddenUserIds(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  viewerId: string,
): Promise<Set<string>> {
  const [{ data: blocks }, { data: mutes }] = await Promise.all([
    supabase.from("user_blocks").select("blocked_id").eq("blocker_id", viewerId),
    supabase.from("user_mutes").select("muted_id").eq("muter_id", viewerId),
  ]);
  const set = new Set<string>();
  for (const b of (blocks ?? []) as { blocked_id: string }[]) set.add(b.blocked_id);
  for (const m of (mutes ?? []) as { muted_id: string }[]) set.add(m.muted_id);
  return set;
}

async function getLatestPublished(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  limit: number,
): Promise<ArticleWithRelations[]> {
  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(Math.ceil(limit / 2));
  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

/** Recent rate/watch/list activity by the given users, as feed stories. */
async function getFollowedActivity(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userIds: string[],
  limit: number,
): Promise<ActivityItem[]> {
  if (userIds.length === 0) return [];
  const actorSel = "id, username, display_name, avatar_url";
  const titleSel = "slug, name, poster_url";
  const [{ data: rated }, { data: watched }, { data: listed }] = await Promise.all([
    supabase
      .from("title_ratings")
      .select(`score, updated_at, actor:profiles(${actorSel}), title:titles(${titleSel})`)
      .in("user_id", userIds)
      .order("updated_at", { ascending: false })
      .limit(limit),
    supabase
      .from("title_watch")
      .select(`created_at, actor:profiles(${actorSel}), title:titles(${titleSel})`)
      .in("user_id", userIds)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("user_lists")
      .select(`id, title, created_at, is_public, actor:profiles(${actorSel})`)
      .in("owner_id", userIds)
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(limit),
  ]);

  const out: ActivityItem[] = [];
  for (const r of (rated ?? []) as Record<string, unknown>[]) {
    const actor = one(r.actor as Maybe<ActivityItem["actor"]>);
    if (!actor) continue;
    out.push({
      id: `rated-${actor.id}-${(one(r.title as Maybe<{ slug: string }>) || {}).slug ?? ""}`,
      kind: "rated",
      actor,
      title: one(r.title as Maybe<NonNullable<ActivityItem["title"]>>),
      score: Number(r.score),
      created_at: r.updated_at as string,
    });
  }
  for (const r of (watched ?? []) as Record<string, unknown>[]) {
    const actor = one(r.actor as Maybe<ActivityItem["actor"]>);
    if (!actor) continue;
    out.push({
      id: `watched-${actor.id}-${(one(r.title as Maybe<{ slug: string }>) || {}).slug ?? ""}`,
      kind: "watched",
      actor,
      title: one(r.title as Maybe<NonNullable<ActivityItem["title"]>>),
      created_at: r.created_at as string,
    });
  }
  for (const r of (listed ?? []) as Record<string, unknown>[]) {
    const actor = one(r.actor as Maybe<ActivityItem["actor"]>);
    if (!actor) continue;
    out.push({
      id: `listed-${r.id as string}`,
      kind: "listed",
      actor,
      listTitle: r.title as string,
      listId: r.id as string,
      created_at: r.created_at as string,
    });
  }
  return out;
}

/**
 * Per-user (cookie-aware, uncached) social reads. These depend on the signed-in
 * viewer, so they must NOT use `use cache` or the cookie-less public client.
 */

export type ReactionSummary = {
  counts: Record<ReactionKind, number>;
  mine: ReactionKind[];
  total: number;
};

const EMPTY_COUNTS: Record<ReactionKind, number> = {
  like: 0,
  love: 0,
  mind_blown: 0,
  scared: 0,
  fire: 0,
};

export async function getReactionSummary(
  articleId: string,
  viewerId: string | null,
): Promise<ReactionSummary> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("reactions")
    .select("kind, user_id")
    .eq("article_id", articleId);

  const counts = { ...EMPTY_COUNTS };
  const mine: ReactionKind[] = [];
  let total = 0;
  for (const r of (data ?? []) as { kind: ReactionKind; user_id: string }[]) {
    counts[r.kind] = (counts[r.kind] ?? 0) + 1;
    total += 1;
    if (viewerId && r.user_id === viewerId) mine.push(r.kind);
  }
  return { counts, mine, total };
}

export async function isFollowing(
  followerId: string,
  targetType: FollowTarget,
  targetId: string,
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("follows")
    .select("target_id")
    .eq("follower_id", followerId)
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .maybeSingle();
  return Boolean(data);
}

/** Articles from everything the user follows: authors, categories, titles, tags. */
export async function getFollowingFeed(
  followerId: string,
  limit = 30,
): Promise<ArticleWithRelations[]> {
  const supabase = await createSupabaseServerClient();

  const { data: follows } = await supabase
    .from("follows")
    .select("target_type, target_id")
    .eq("follower_id", followerId);

  const rows = (follows ?? []) as { target_type: FollowTarget; target_id: string }[];
  const users = rows.filter((r) => r.target_type === "user").map((r) => r.target_id);
  const categories = rows.filter((r) => r.target_type === "category").map((r) => r.target_id);
  const titles = rows.filter((r) => r.target_type === "title").map((r) => r.target_id);
  const tags = rows.filter((r) => r.target_type === "tag").map((r) => r.target_id);

  if (!users.length && !categories.length && !titles.length && !tags.length) return [];

  // Tag follows → resolve to article ids via the join table.
  let tagArticleIds: string[] = [];
  if (tags.length) {
    const { data: tagRows } = await supabase
      .from("article_tags")
      .select("article_id")
      .in("tag_id", tags);
    tagArticleIds = [...new Set((tagRows ?? []).map((r) => (r as { article_id: string }).article_id))];
  }

  // Build an OR filter across the followed dimensions.
  const ors: string[] = [];
  if (users.length) ors.push(`author_id.in.(${users.join(",")})`);
  if (categories.length) ors.push(`category_id.in.(${categories.join(",")})`);
  if (titles.length) ors.push(`title_id.in.(${titles.join(",")})`);
  if (tagArticleIds.length) ors.push(`id.in.(${tagArticleIds.join(",")})`);
  if (!ors.length) return [];

  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .or(ors.join(","))
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

export async function getNotifications(
  recipientId: string,
  limit = 40,
): Promise<NotificationWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("notifications")
    .select(
      `*,
       actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url),
       article:articles(slug, title)`,
    )
    .eq("recipient_id", recipientId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as NotificationWithContext[];
}

export async function getUnreadNotificationCount(recipientId: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("recipient_id", recipientId)
    .is("read_at", null);
  return count ?? 0;
}

export type TitleRatingSummary = { avg: number | null; count: number; mine: number | null };

/** Community rating average + the viewer's own score for a title. */
export async function getTitleRatingSummary(
  titleId: string,
  viewerId: string | null,
): Promise<TitleRatingSummary> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("title_ratings").select("user_id, score").eq("title_id", titleId);
  const rows = (data ?? []) as { user_id: string; score: number }[];
  if (rows.length === 0) return { avg: null, count: 0, mine: null };
  const sum = rows.reduce((n, r) => n + Number(r.score), 0);
  const mine = viewerId ? rows.find((r) => r.user_id === viewerId)?.score ?? null : null;
  return { avg: Math.round((sum / rows.length) * 10) / 10, count: rows.length, mine: mine };
}

/** Distribution of community ratings for a title (buckets 1–10). */
export async function getTitleRatingHistogram(titleId: string): Promise<number[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("title_ratings").select("score").eq("title_id", titleId);
  const buckets = new Array(10).fill(0) as number[];
  for (const r of (data ?? []) as { score: number }[]) {
    const b = Math.min(10, Math.max(1, Math.round(Number(r.score))));
    buckets[b - 1] += 1;
  }
  return buckets;
}

export async function isWatched(titleId: string, viewerId: string | null): Promise<boolean> {
  if (!viewerId) return false;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("title_watch")
    .select("title_id")
    .eq("user_id", viewerId)
    .eq("title_id", titleId)
    .maybeSingle();
  return Boolean(data);
}

export type ListWithCount = UserList & { count: number };

/** A user's lists (RLS hides private ones from other viewers) with item counts. */
export async function getUserLists(ownerId: string): Promise<ListWithCount[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("user_lists")
    .select("*, user_list_items(count)")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });
  return ((data ?? []) as unknown as (UserList & { user_list_items: { count: number }[] })[]).map(
    (l) => {
      const { user_list_items, ...rest } = l;
      return { ...(rest as UserList), count: user_list_items?.[0]?.count ?? 0 };
    },
  );
}

export type ListItemTitle = TitleEntity & { note: string | null };

export async function getListById(
  id: string,
): Promise<{ list: UserList; items: ListItemTitle[] } | null> {
  const supabase = await createSupabaseServerClient();
  const { data: list } = await supabase.from("user_lists").select("*").eq("id", id).maybeSingle();
  if (!list) return null;
  const { data: items } = await supabase
    .from("user_list_items")
    .select("note, position, title:titles(*)")
    .eq("list_id", id)
    .order("position", { ascending: true });
  const mapped = ((items ?? []) as unknown as { note: string | null; title: TitleEntity | null }[])
    .filter((r) => r.title)
    .map((r) => ({ ...(r.title as TitleEntity), note: r.note }));
  return { list: list as UserList, items: mapped };
}

/** Titles a user has marked watched (most recent first). */
export async function getWatchedTitles(userId: string, limit = 24): Promise<TitleEntity[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("title_watch")
    .select("created_at, title:titles(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as unknown as { title: TitleEntity | null }[])
    .map((r) => r.title)
    .filter((t): t is TitleEntity => Boolean(t));
}

export type RatedTitle = TitleEntity & { score: number };

/** Titles a user has rated, with their score (most recent first). */
export async function getUserRatings(userId: string, limit = 24): Promise<RatedTitle[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("title_ratings")
    .select("score, updated_at, title:titles(*)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as unknown as { score: number; title: TitleEntity | null }[])
    .filter((r) => r.title)
    .map((r) => ({ ...(r.title as TitleEntity), score: Number(r.score) }));
}
