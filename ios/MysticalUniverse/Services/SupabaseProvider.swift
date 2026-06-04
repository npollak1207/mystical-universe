import Foundation
import Supabase

/// Single shared Supabase client, talking to the SAME backend as the web app
/// (URL + anon key come from Secrets.xcconfig → Info.plist → Config).
///
/// The supabase-swift PostgREST client ships a date-decoding strategy that
/// handles Postgres `timestamptz` values, so model `Date` fields decode
/// directly from `.execute().value`.
enum Supa {
    static let client = SupabaseClient(
        supabaseURL: Config.supabaseURL,
        supabaseKey: Config.supabaseAnonKey
    )
}

/// The `*, category, author, tags, title_ref` embed used by article reads,
/// mirroring `ARTICLE_SELECT` on the web.
let ARTICLE_SELECT = """
*,
category:categories(*),
author:profiles!articles_author_id_fkey(id, username, display_name, avatar_url),
article_tags(tag:tags(*)),
title_ref:titles(*)
"""

/// Posts embed: author + optional attached title + poll options.
let POST_SELECT = """
*,
author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url),
title_ref:titles(*),
article_ref:articles(id, slug, title, hero_image_url),
poll_options(id, post_id, label, position)
"""
