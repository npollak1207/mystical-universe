"use server";

import { createSupabasePublicClient } from "@/lib/supabase/server";

/** Fire-and-forget view increment via the SECURITY DEFINER RPC. */
export async function incrementView(slug: string): Promise<void> {
  const supabase = createSupabasePublicClient();
  await supabase.rpc("increment_article_views", { article_slug: slug });
}
