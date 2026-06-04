import SwiftUI

/// Per-article theming (mirrors `src/lib/article-theme.ts`). Stored as jsonb;
/// all fields optional, `{}` = the site's standard look.
struct ArticleTheme: Codable, Hashable {
    var accent: String? = nil
    var width: String? = nil          // "standard" | "wide"
    var dropcap: Bool? = nil
    var hero: String? = nil           // "standard" | "full" | "gradient"
    var headingFont: String? = nil
    var bodyFont: String? = nil
    var font: String? = nil           // legacy body font key

    var accentColor: Color? {
        guard let accent, accent.hasPrefix("#") else { return nil }
        let hex = String(accent.dropFirst())
        guard let v = UInt(hex, radix: 16), hex.count == 6 else { return nil }
        return Color(hex: v)
    }
    var isWide: Bool { width == "wide" }
    var dropCapEnabled: Bool { dropcap == true }
    var heroStyle: HeroStyle {
        switch hero { case "full": return .full; case "gradient": return .gradient; default: return .standard }
    }
    enum HeroStyle { case standard, full, gradient }

    /// Map a web font key to an iOS font design (closest available stand-in).
    var bodyFontDesign: Font.Design {
        switch (bodyFont ?? font) {
        case "lora", "merriweather", "eb-garamond", "playfair": return .serif
        case "geist-mono", "jetbrains-mono": return .monospaced
        default: return .default
        }
    }
    var headingFontDesign: Font.Design {
        switch headingFont {
        case "lora", "merriweather", "eb-garamond", "playfair", "source-serif", "roboto-slab": return .serif
        case "bebas-neue", "archivo", "montserrat", "dm-sans", "inter", "oswald", "poppins", "space-grotesk": return .default
        default: return .default
        }
    }

    /// Font keys offered in the editor (mirrors the web FONT_OPTIONS).
    static let fontOptions: [(key: String, label: String)] = [
        ("", "Default"),
        ("inter", "Inter"), ("dm-sans", "DM Sans"), ("montserrat", "Montserrat"),
        ("poppins", "Poppins"), ("space-grotesk", "Space Grotesk"),
        ("lora", "Lora"), ("merriweather", "Merriweather"), ("eb-garamond", "EB Garamond"),
        ("source-serif", "Source Serif"), ("playfair", "Playfair"), ("archivo", "Archivo"),
        ("oswald", "Oswald"), ("bebas-neue", "Bebas Neue"), ("roboto-slab", "Roboto Slab"),
        ("geist-mono", "Geist Mono"), ("jetbrains-mono", "JetBrains Mono"),
    ]

    /// One-tap theme looks (mirrors the web THEME_PRESETS).
    static let presets: [(name: String, theme: ArticleTheme)] = [
        ("Default", ArticleTheme()),
        ("Editorial", ArticleTheme(width: "wide", dropcap: true, headingFont: "playfair", bodyFont: "lora")),
        ("Bold", ArticleTheme(accent: "#f87171", headingFont: "oswald")),
        ("Classic", ArticleTheme(headingFont: "eb-garamond", bodyFont: "merriweather")),
        ("Terminal", ArticleTheme(accent: "#34d399", headingFont: "jetbrains-mono", bodyFont: "jetbrains-mono")),
    ]

    /// Accent swatches offered in the theme panel.
    static let accentSwatches: [String] = ["#8b5cf6", "#f87171", "#34d399", "#60a5fa", "#fbbf24", "#f472b6"]
}
