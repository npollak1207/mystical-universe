import Foundation

/// App configuration read from Info.plist, which is populated from
/// `Secrets.xcconfig` at build time (SUPABASE_URL / SUPABASE_ANON_KEY).
enum Config {
    static let supabaseURL: URL = {
        guard
            let raw = Bundle.main.object(forInfoDictionaryKey: "SUPABASE_URL") as? String,
            let url = URL(string: raw.trimmingCharacters(in: .whitespacesAndNewlines)),
            url.scheme != nil
        else {
            fatalError("""
            Missing/invalid SUPABASE_URL. Copy Secrets.xcconfig.example to \
            Secrets.xcconfig and fill it in, then re-run `xcodegen generate`.
            """)
        }
        return url
    }()

    static let supabaseAnonKey: String = {
        guard
            let key = Bundle.main.object(forInfoDictionaryKey: "SUPABASE_ANON_KEY") as? String,
            !key.isEmpty
        else {
            fatalError("Missing SUPABASE_ANON_KEY — see Secrets.xcconfig.example.")
        }
        return key.trimmingCharacters(in: .whitespacesAndNewlines)
    }()

    /// Base URL of the web app's API (the `/api/m/*` endpoints). Defaults to
    /// localhost for `npm run dev`; set API_BASE_URL in Secrets.xcconfig to the
    /// deployed site for release builds.
    static let apiBaseURL: URL = {
        let fallback = URL(string: "http://localhost:3000") ?? URL(fileURLWithPath: "/")
        let raw = (Bundle.main.object(forInfoDictionaryKey: "API_BASE_URL") as? String)?
            .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if raw.isEmpty { return fallback }
        return URL(string: raw) ?? fallback
    }()
}
