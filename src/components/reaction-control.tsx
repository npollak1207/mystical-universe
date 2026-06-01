import { getCurrentProfile } from "@/lib/dal";
import { getReactionSummary } from "@/lib/social";
import { ReactionBar } from "@/components/reaction-bar";

/** Server wrapper resolving reaction counts + the viewer's reactions (dynamic). */
export async function ReactionControl({ articleId }: { articleId: string }) {
  const profile = await getCurrentProfile();
  const summary = await getReactionSummary(articleId, profile?.id ?? null);

  return (
    <ReactionBar
      articleId={articleId}
      initialCounts={summary.counts}
      initialMine={summary.mine}
      signedIn={Boolean(profile)}
    />
  );
}
