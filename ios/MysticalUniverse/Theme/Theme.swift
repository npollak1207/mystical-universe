import SwiftUI
import UIKit

/// The Mystical Universe ("Marquee") design system, ported from `globals.css`:
/// a near-black, poster-forward base with a single Cosmic Violet accent.
enum Theme {
    // Surfaces
    static let night  = Color(hex: 0x08080A)  // page background
    static let panel  = Color(hex: 0x141418)  // cards / raised surfaces
    static let panel2 = Color(hex: 0x1C1C22)  // nested surfaces / inputs
    static let line   = Color(hex: 0x2A2A30)  // hairline borders
    static let faint  = Color(hex: 0x26262E)  // skeletons / placeholders

    // Text
    static let snow  = Color(hex: 0xF5F4F7)   // primary text
    static let muted = Color(hex: 0x9A9AA4)   // secondary / meta

    // Accent
    static let accent       = Color(hex: 0x8B5CF6)
    static let accentBright = Color(hex: 0xA78BFA)
    static let accentSoft   = Color(hex: 0x8B5CF6).opacity(0.15)
    static let gold         = Color(hex: 0xFFB43D)

    static let brandGradient = LinearGradient(
        colors: [Color(hex: 0x8B5CF6), Color(hex: 0x6D3CF5), Color(hex: 0x3A0CA3)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )

    // Type — oversized display + clean body. (System stand-ins for
    // Archivo/Inter until the brand fonts are bundled.)
    static func display(_ size: CGFloat, _ weight: Font.Weight = .heavy) -> Font {
        .system(size: size, weight: weight, design: .default)
    }
    static func body(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .default)
    }
}

extension Color {
    init(hex: UInt, alpha: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: alpha
        )
    }

    /// Parse a "#rrggbb" string. Returns nil if malformed.
    init?(hexString: String) {
        let hex = hexString.hasPrefix("#") ? String(hexString.dropFirst()) : hexString
        guard hex.count == 6, let v = UInt(hex, radix: 16) else { return nil }
        self.init(hex: v)
    }

    /// "#rrggbb" string for the current color (used by the editor color picker).
    func toHexString() -> String {
        let ui = UIColor(self)
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        ui.getRed(&r, green: &g, blue: &b, alpha: &a)
        return String(format: "#%02x%02x%02x", Int(round(r * 255)), Int(round(g * 255)), Int(round(b * 255)))
    }
}

// MARK: - Reusable styles

/// Card container matching the web `.card` surface.
struct CardBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .background(Theme.panel, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(Theme.line, lineWidth: 1)
            )
    }
}

extension View {
    func cardSurface() -> some View { modifier(CardBackground()) }
}
