import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/dal";
import { BookmarkButton } from "@/components/bookmark-button";

/** Server wrapper that resolves the current user's bookmark state (dynamic). */
export async function BookmarkControl({ articleId }: { articleId: string }) {
  const profile = await getCurrentProfile();

  let bookmarked = false;
  if (profile) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("bookmarks")
      .select("article_id")
      .eq("user_id", profile.id)
      .eq("article_id", articleId)
      .maybeSingle();
    bookmarked = Boolean(data);
  }

  return (
    <BookmarkButton articleId={articleId} initialBookmarked={bookmarked} signedIn={Boolean(profile)} />
  );
}
