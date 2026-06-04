import Foundation
import Supabase

/// Multi-entity search: articles, titles, and people. Mirrors the web
/// `getSearchSuggestions` — substring (`ilike`) matching across all entities so
/// partial queries behave consistently as you type.
enum SearchService {
    struct Results {
        var articles: [Article] = []
        var titles: [Title] = []          // titles already in the local catalog
        var tmdb: [TmdbResult] = []       // TMDB matches not yet in the catalog
        var people: [Profile] = []
        var isEmpty: Bool { articles.isEmpty && titles.isEmpty && tmdb.isEmpty && people.isEmpty }
    }

    static func search(_ query: String) async throws -> Results {
        // Sanitize like the web does: strip % and , so they can't break ilike/or().
        let term = query.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "%", with: " ").replacingOccurrences(of: ",", with: " ")
        guard term.count >= 2 else { return Results() }
        let like = "%\(term)%"
        async let articles = articleSearch(like)
        async let titles = titleSearch(like)
        async let people = peopleSearch(like)
        async let tmdb = (try? await WebAPI.tmdbSearch(query: term)) ?? []

        let localTitles = await titles
        // Drop TMDB rows already represented by a local title (by name).
        let localNames = Set(localTitles.map { $0.name.lowercased() })
        let tmdbOnly = (await tmdb).filter { !localNames.contains($0.name.lowercased()) }
        return Results(articles: await articles, titles: localTitles, tmdb: tmdbOnly, people: await people)
    }

    private static func articleSearch(_ like: String) async -> [Article] {
        (try? await Supa.client.from("articles")
            .select(ARTICLE_SELECT)
            .eq("status", value: "published")
            .or("title.ilike.\(like),dek.ilike.\(like)")
            .order("published_at", ascending: false)
            .limit(15)
            .execute().value) ?? []
    }

    private static func titleSearch(_ like: String) async -> [Title] {
        (try? await Supa.client.from("titles")
            .select()
            .ilike("name", pattern: like)
            .limit(15)
            .execute().value) ?? []
    }

    private static func peopleSearch(_ like: String) async -> [Profile] {
        (try? await Supa.client.from("profiles")
            .select()
            .or("username.ilike.\(like),display_name.ilike.\(like)")
            .limit(15)
            .execute().value) ?? []
    }
}
