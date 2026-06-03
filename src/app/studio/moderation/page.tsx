import Link from "next/link";
import { format } from "date-fns";
import { requireRole } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setCommentHidden, resolveReport } from "@/lib/actions/comments";
import { resolvePostReport, resolveArticleReport } from "@/lib/actions/safety";
import { deleteArticle } from "@/lib/actions/articles";

type ReportRow = {
  id: string;
  reason: string;
  created_at: string;
  reporter: { username: string; display_name: string } | null;
  comment: {
    id: string;
    body: string;
    hidden: boolean;
    author: { username: string; display_name: string } | null;
    article: { slug: string; title: string } | null;
  } | null;
};

type ArticleReportRow = {
  id: string;
  reason: string;
  created_at: string;
  reporter: { username: string; display_name: string } | null;
  article: { id: string; slug: string; title: string; status: string; author: { username: string } | null } | null;
};

type PostReportRow = {
  id: string;
  reason: string;
  created_at: string;
  reporter: { username: string; display_name: string } | null;
  post: { id: string; body: string; author: { username: string; display_name: string } | null } | null;
};

type HiddenRow = {
  id: string;
  body: string;
  created_at: string;
  author: { username: string; display_name: string } | null;
  article: { slug: string; title: string } | null;
};

const btn =
  "rounded-full border border-line px-3 py-1 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright";

export default async function ModerationStudio() {
  await requireRole("author");
  const supabase = await createSupabaseServerClient();

  const [{ data: reportData }, { data: hiddenData }, { data: postReportData }, { data: articleReportData }] = await Promise.all([
    supabase
      .from("comment_reports")
      .select(
        "id, reason, created_at, reporter:profiles(username, display_name), comment:comments(id, body, hidden, author:profiles(username, display_name), article:articles(slug, title))",
      )
      .eq("status", "open")
      .order("created_at", { ascending: false }),
    supabase
      .from("comments")
      .select("id, body, created_at, author:profiles(username, display_name), article:articles(slug, title)")
      .eq("hidden", true)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("post_reports")
      .select("id, reason, created_at, reporter:profiles(username, display_name), post:posts(id, body, author:profiles(username, display_name))")
      .eq("status", "open")
      .order("created_at", { ascending: false }),
    supabase
      .from("article_reports")
      .select("id, reason, created_at, reporter:profiles(username, display_name), article:articles(id, slug, title, status, author:profiles(username))")
      .eq("status", "open")
      .order("created_at", { ascending: false }),
  ]);

  const reports = (reportData ?? []) as unknown as ReportRow[];
  const hidden = (hiddenData ?? []) as unknown as HiddenRow[];
  const postReports = (postReportData ?? []) as unknown as PostReportRow[];
  const articleReports = (articleReportData ?? []) as unknown as ArticleReportRow[];

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display text-2xl font-bold text-snow">Moderation</h1>
        <p className="mt-2 text-sm text-muted">
          Reader-flagged comments and anything you&rsquo;ve hidden. Hiding removes a comment from the
          public thread; it stays here so you can reverse it.
        </p>
      </div>

      <section>
        <h2 className="font-display font-semibold text-snow">
          Open reports <span className="text-muted">({reports.length})</span>
        </h2>
        {reports.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line p-6 text-center text-muted">
            Nothing flagged — all clear.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {reports.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-panel p-4">
                <p className="text-xs text-muted">
                  Reported {format(new Date(r.created_at), "MMM d, HH:mm")}
                  {r.reporter ? ` by @${r.reporter.username}` : ""} · reason: {r.reason}
                </p>
                {r.comment ? (
                  <>
                    <p className="mt-2 whitespace-pre-wrap text-snow">{r.comment.body}</p>
                    <p className="mt-1 text-xs text-muted">
                      — {r.comment.author ? `@${r.comment.author.username}` : "unknown"}
                      {r.comment.article && (
                        <>
                          {" on "}
                          <Link href={`/article/${r.comment.article.slug}`} className="text-accent-bright">
                            {r.comment.article.title}
                          </Link>
                        </>
                      )}
                      {r.comment.hidden && <span className="ml-2 text-gold">currently hidden</span>}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={setCommentHidden}>
                        <input type="hidden" name="id" value={r.comment.id} />
                        <input type="hidden" name="hidden" value={r.comment.hidden ? "false" : "true"} />
                        <button type="submit" className={btn}>
                          {r.comment.hidden ? "Unhide" : "Hide comment"}
                        </button>
                      </form>
                      <form action={resolveReport}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="status" value="resolved" />
                        <button type="submit" className={btn}>Mark resolved</button>
                      </form>
                      <form action={resolveReport}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="status" value="dismissed" />
                        <button type="submit" className={btn}>Dismiss</button>
                      </form>
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted">The reported comment was deleted.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="font-display font-semibold text-snow">
          Reported posts <span className="text-muted">({postReports.length})</span>
        </h2>
        {postReports.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line p-6 text-center text-muted">No reported posts.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {postReports.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-panel p-4">
                <p className="text-xs text-muted">
                  Reported {format(new Date(r.created_at), "MMM d, HH:mm")}
                  {r.reporter ? ` by @${r.reporter.username}` : ""} · {r.reason}
                </p>
                {r.post ? (
                  <>
                    <p className="mt-2 whitespace-pre-wrap text-snow">{r.post.body || "(no text)"}</p>
                    <p className="mt-1 text-xs text-muted">
                      — {r.post.author ? `@${r.post.author.username}` : "unknown"} ·{" "}
                      <Link href={`/post/${r.post.id}`} className="text-accent-bright">view post</Link>
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted">The reported post was deleted.</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={resolvePostReport}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value="resolved" />
                    <button type="submit" className={btn}>Mark resolved</button>
                  </form>
                  <form action={resolvePostReport}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value="dismissed" />
                    <button type="submit" className={btn}>Dismiss</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="font-display font-semibold text-snow">
          Reported articles <span className="text-muted">({articleReports.length})</span>
        </h2>
        {articleReports.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line p-6 text-center text-muted">No reported articles.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {articleReports.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-panel p-4">
                <p className="text-xs text-muted">
                  Reported {format(new Date(r.created_at), "MMM d, HH:mm")}
                  {r.reporter ? ` by @${r.reporter.username}` : ""} · {r.reason}
                </p>
                {r.article ? (
                  <>
                    <p className="mt-2 font-medium text-snow">
                      {r.article.title}
                      <span className="ml-2 text-xs text-muted">{r.article.status}</span>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      — {r.article.author ? `@${r.article.author.username}` : "unknown"} ·{" "}
                      <Link href={`/article/${r.article.slug}`} className="text-accent-bright">view</Link>
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={deleteArticle}>
                        <input type="hidden" name="id" value={r.article.id} />
                        <button type="submit" className={btn}>Remove (trash)</button>
                      </form>
                      <form action={resolveArticleReport}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="status" value="resolved" />
                        <button type="submit" className={btn}>Mark resolved</button>
                      </form>
                      <form action={resolveArticleReport}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="status" value="dismissed" />
                        <button type="submit" className={btn}>Dismiss</button>
                      </form>
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted">The reported article was deleted.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="font-display font-semibold text-snow">
          Hidden comments <span className="text-muted">({hidden.length})</span>
        </h2>
        {hidden.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-line p-6 text-center text-muted">None hidden.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {hidden.map((c) => (
              <li key={c.id} className="rounded-2xl border border-line bg-panel p-4">
                <p className="whitespace-pre-wrap text-snow">{c.body}</p>
                <p className="mt-1 text-xs text-muted">
                  — {c.author ? `@${c.author.username}` : "unknown"}
                  {c.article && (
                    <>
                      {" on "}
                      <Link href={`/article/${c.article.slug}`} className="text-accent-bright">
                        {c.article.title}
                      </Link>
                    </>
                  )}{" "}
                  · {format(new Date(c.created_at), "MMM d, HH:mm")}
                </p>
                <form action={setCommentHidden} className="mt-3">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="hidden" value="false" />
                  <button type="submit" className={btn}>Unhide</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
