"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { toggleLike, toggleRepost, deletePost, editPost, setPinnedPost } from "@/lib/actions/posts";
import { togglePostBookmark } from "@/lib/actions/bookmarks";
import { reportPost, blockUser, muteUser } from "@/lib/actions/safety";
import { Avatar } from "@/components/avatar";
import { PollView } from "@/components/poll-view";
import { Film, FileText, Reply, Repeat, Heart, Bookmark } from "@/components/icons";
import type { PostWithContext } from "@/lib/database.types";

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** 1–4 image grid (falls back to the legacy single image_url), with alt text. */
function PostImages({ post }: { post: PostWithContext }) {
  const imgs = post.image_urls?.length ? post.image_urls : post.image_url ? [post.image_url] : [];
  if (imgs.length === 0) return null;
  const altOf = (i: number) => post.image_alts?.[i] || "";
  if (imgs.length === 1) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={imgs[0]} alt={altOf(0)} className="mt-2 max-h-96 w-full rounded-xl border border-line object-cover" />
    );
  }
  return (
    <div className="mt-2 grid grid-cols-2 gap-1 overflow-hidden rounded-xl border border-line">
      {imgs.map((u, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={u} alt={altOf(i)} className={`h-44 w-full object-cover ${imgs.length === 3 && i === 0 ? "col-span-2" : ""}`} />
      ))}
    </div>
  );
}

/** Inline video player for posts that carry an uploaded video. */
function PostVideo({ post }: { post: PostWithContext }) {
  if (!post.video_url) return null;
  return (
    <video src={post.video_url} controls playsInline className="mt-2 max-h-96 w-full rounded-xl border border-line bg-black" />
  );
}

/** Sanitized inline rendering for post bodies: spoiler/bold/italic/links/mentions. */
function postBodyHtml(body: string): string {
  let h = escapeHtml(body);
  h = h.replace(/\|\|([^|]+)\|\|/g, '<span class="spoiler" tabindex="0">$1</span>');
  h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  h = h.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  h = h.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer nofollow" class="text-accent-bright hover:underline">$1</a>',
  );
  h = h.replace(
    /(^|\s)(https?:\/\/[^\s<]+)/g,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer nofollow" class="text-accent-bright hover:underline">$2</a>',
  );
  h = h.replace(
    /(^|\s)@([a-z0-9_]{3,30})/gi,
    '$1<a href="/author/$2" class="text-accent-bright hover:underline">@$2</a>',
  );
  return h.replace(/\n/g, "<br/>");
}

function TitleChip({ title, season, episode }: { title: NonNullable<PostWithContext["title"]>; season: number | null; episode: number | null }) {
  const ep = season != null ? `S${season}${episode != null ? `E${episode}` : ""}` : null;
  return (
    <Link
      href={`/title/${title.slug}`}
      className="mt-2 inline-flex items-center gap-2 rounded-full border border-line bg-panel2 py-1 pl-1 pr-3 text-sm transition hover:border-accent/50"
    >
      {title.poster_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={title.poster_url} alt="" className="h-7 w-5 rounded object-cover" />
      ) : (
        <span className="grid h-7 w-5 place-items-center rounded bg-faint text-muted">
          <Film className="h-3 w-3" />
        </span>
      )}
      <span className="font-medium text-accent-bright">{title.name}</span>
      {ep && <span className="rounded bg-accent/15 px-1.5 text-xs text-accent-bright">{ep}</span>}
    </Link>
  );
}

export function PostCard({
  post,
  signedIn,
  canDelete,
  onReplyClick,
  replyActive,
}: {
  post: PostWithContext;
  signedIn: boolean;
  canDelete: boolean;
  /** When provided, the reply control opens an inline composer instead of linking to the post page. */
  onReplyClick?: () => void;
  replyActive?: boolean;
}) {
  const router = useRouter();
  const [liked, setLiked] = useState(post.viewer_liked);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [reposts, setReposts] = useState(post.repost_count);
  const [bookmarked, setBookmarked] = useState(Boolean(post.viewer_bookmarked));
  const [copied, setCopied] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [, startTransition] = useTransition();

  function guard(): boolean {
    if (signedIn) return true;
    router.push("/login?next=" + encodeURIComponent(window.location.pathname));
    return false;
  }

  function like() {
    if (!guard()) return;
    const next = !liked;
    setLiked(next);
    setLikeCount((n) => n + (next ? 1 : -1));
    startTransition(() => void toggleLike(post.id));
  }
  function repost() {
    if (!guard()) return;
    setReposts((n) => n + 1);
    startTransition(() => void toggleRepost(post.id));
  }
  function bookmark() {
    if (!guard()) return;
    setBookmarked((b) => !b);
    startTransition(() => void togglePostBookmark(post.id));
  }
  async function share() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/post/${post.id}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }
  function saveEdit() {
    const fd = new FormData();
    fd.set("id", post.id);
    fd.set("body", draft);
    startTransition(async () => {
      await editPost(fd);
      setEditing(false);
    });
  }

  const when = formatDistanceToNowStrict(new Date(post.created_at), { addSuffix: false });
  const scheduled = post.publish_at ? new Date(post.publish_at) > new Date() : false;
  const replyNote =
    post.reply_scope === "following"
      ? "Accounts the author follows can reply"
      : post.reply_scope === "mentioned"
        ? "Only mentioned accounts can reply"
        : null;

  return (
    <article className="border-b border-line p-4">
      <div className="flex gap-3">
        <Link href={`/author/${post.author.username}`} className="flex-none">
          <Avatar name={post.author.display_name} src={post.author.avatar_url} size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm">
            <Link href={`/author/${post.author.username}`} className="font-semibold text-snow hover:underline">
              {post.author.display_name}
            </Link>
            <span className="text-muted">@{post.author.username}</span>
            <Link href={`/post/${post.id}`} className="text-muted hover:underline">· {when}</Link>
            {post.edited && <span className="text-xs text-muted">· edited</span>}
            {scheduled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-bright">
                Scheduled
              </span>
            )}

            {/* Overflow menu */}
            <div className="relative ml-auto">
              <button type="button" onClick={() => setMenu((m) => !m)} className="px-1 text-muted hover:text-snow" aria-label="More">⋯</button>
              {menu && (
                <div className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-line bg-panel2 p-1 text-sm shadow-xl">
                  {canDelete ? (
                    <>
                      <button type="button" onClick={() => { setEditing(true); setMenu(false); }} className="block w-full rounded-lg px-3 py-1.5 text-left text-snow hover:bg-accent/10">Edit</button>
                      <form action={setPinnedPost}>
                        <input type="hidden" name="id" value={post.id} />
                        <button type="submit" className="block w-full rounded-lg px-3 py-1.5 text-left text-snow hover:bg-accent/10">Pin to profile</button>
                      </form>
                      <form action={deletePost} onSubmit={(e) => { if (!window.confirm("Delete this post?")) e.preventDefault(); }}>
                        <input type="hidden" name="id" value={post.id} />
                        <button type="submit" className="block w-full rounded-lg px-3 py-1.5 text-left text-gold hover:bg-gold/10">Delete</button>
                      </form>
                    </>
                  ) : signedIn ? (
                    <>
                      <form action={reportPost}>
                        <input type="hidden" name="postId" value={post.id} />
                        <input type="hidden" name="reason" value="Reported from feed" />
                        <button type="submit" className="block w-full rounded-lg px-3 py-1.5 text-left text-snow hover:bg-accent/10">Report</button>
                      </form>
                      <form action={muteUser}>
                        <input type="hidden" name="userId" value={post.author_id} />
                        <button type="submit" className="block w-full rounded-lg px-3 py-1.5 text-left text-snow hover:bg-accent/10">Mute @{post.author.username}</button>
                      </form>
                      <form action={blockUser} onSubmit={(e) => { if (!window.confirm(`Block @${post.author.username}?`)) e.preventDefault(); }}>
                        <input type="hidden" name="userId" value={post.author_id} />
                        <button type="submit" className="block w-full rounded-lg px-3 py-1.5 text-left text-gold hover:bg-gold/10">Block @{post.author.username}</button>
                      </form>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {editing ? (
            <div className="mt-1">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-line bg-panel2 p-2 text-sm text-snow focus:border-accent focus:outline-none"
              />
              <div className="mt-1 flex gap-2 text-sm">
                <button type="button" onClick={saveEdit} className="btn-neon px-3 py-1">Save</button>
                <button type="button" onClick={() => { setEditing(false); setDraft(post.body); }} className="text-muted hover:text-snow">Cancel</button>
              </div>
            </div>
          ) : (
            post.body && (
              <p
                className="mt-1 break-words text-[15px] leading-relaxed text-[#e9e9ee]"
                dangerouslySetInnerHTML={{ __html: postBodyHtml(post.body) }}
              />
            )
          )}

          {post.poll && <PollView postId={post.id} poll={post.poll} signedIn={signedIn} />}

          {post.title && <TitleChip title={post.title} season={post.season} episode={post.episode} />}

          {post.article && (
            <Link
              href={`/article/${post.article.slug}`}
              className="mt-2 flex gap-3 overflow-hidden rounded-xl border border-line transition hover:border-accent/40"
            >
              {post.article.hero_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.article.hero_image_url} alt="" className="h-20 w-28 flex-none object-cover" />
              ) : (
                <span className="grid h-20 w-28 flex-none place-items-center bg-faint text-muted">
                  <FileText className="h-6 w-6" />
                </span>
              )}
              <span className="min-w-0 flex-1 py-2 pr-3">
                <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-accent-bright">
                  <FileText className="h-3 w-3" />
                  {post.article.kind === "review" ? "Review" : post.article.kind === "list" ? "List" : "Article"}
                </span>
                <span className="mt-0.5 line-clamp-2 font-display font-bold leading-snug text-snow">
                  {post.article.title}
                </span>
              </span>
            </Link>
          )}

          <PostImages post={post} />
          <PostVideo post={post} />

          {post.link_url && (
            <a
              href={post.link_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="mt-2 flex gap-3 overflow-hidden rounded-xl border border-line transition hover:border-accent/40"
            >
              {post.link_image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.link_image} alt="" className="h-20 w-28 flex-none object-cover" />
              )}
              <span className="min-w-0 flex-1 py-2 pr-3">
                <span className="line-clamp-1 text-sm font-semibold text-snow">{post.link_title || post.link_url}</span>
                {post.link_description && <span className="line-clamp-2 text-xs text-muted">{post.link_description}</span>}
                <span className="block truncate text-[11px] text-muted">{hostOf(post.link_url)}</span>
              </span>
            </a>
          )}

          {post.reposted && (
            <Link href={`/post/${post.reposted.id}`} className="mt-2 block rounded-xl border border-line p-3 transition hover:border-accent/40">
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <Avatar name={post.reposted.author.display_name} src={post.reposted.author.avatar_url} size={18} />
                <span className="font-medium text-snow">{post.reposted.author.display_name}</span>
                <span>@{post.reposted.author.username}</span>
              </span>
              {post.reposted.body && <p className="mt-1 line-clamp-4 text-sm text-[#cdcdd4]">{post.reposted.body}</p>}
              {post.reposted.title && (
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent-bright">
                  <Film className="h-3 w-3" /> {post.reposted.title.name}
                </span>
              )}
            </Link>
          )}

          {replyNote && <p className="mt-2 text-xs text-muted">🔒 {replyNote}</p>}

          <div className="mt-3 flex items-center gap-6 text-sm text-muted">
            {onReplyClick ? (
              <button type="button" onClick={onReplyClick} aria-label="Reply" aria-pressed={replyActive} className={`flex items-center gap-1.5 hover:text-accent-bright ${replyActive ? "text-accent-bright" : ""}`}>
                <Reply className="h-[18px] w-[18px]" />
                {post.reply_count > 0 && <span className="tabular-nums">{post.reply_count}</span>}
              </button>
            ) : (
              <Link href={`/post/${post.id}`} className="flex items-center gap-1.5 hover:text-accent-bright" aria-label="Reply">
                <Reply className="h-[18px] w-[18px]" />
                {post.reply_count > 0 && <span className="tabular-nums">{post.reply_count}</span>}
              </Link>
            )}
            <button type="button" onClick={repost} className="flex items-center gap-1.5 hover:text-accent-bright" aria-label="Repost">
              <Repeat className="h-[18px] w-[18px]" />
              {reposts > 0 && <span className="tabular-nums">{reposts}</span>}
            </button>
            <button type="button" onClick={like} aria-pressed={liked} aria-label="Like" className={`flex items-center gap-1.5 hover:text-accent-bright ${liked ? "text-accent-bright" : ""}`}>
              <Heart className="h-[18px] w-[18px]" fill={liked} />
              {likeCount > 0 && <span className="tabular-nums">{likeCount}</span>}
            </button>
            <button type="button" onClick={bookmark} aria-pressed={bookmarked} className={`hover:text-accent-bright ${bookmarked ? "text-accent-bright" : ""}`} aria-label="Bookmark">
              <Bookmark className="h-[18px] w-[18px]" fill={bookmarked} />
            </button>
            <button type="button" onClick={share} className="ml-auto hover:text-accent-bright">
              {copied ? "Copied!" : "Share"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
