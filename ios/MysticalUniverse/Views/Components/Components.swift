import SwiftUI

// MARK: - Loadable state

/// Generic async-load state for a screen section.
enum Loadable<Value> {
    case idle
    case loading
    case loaded(Value)
    case failed(String)
}

// MARK: - Remote image

/// Async network image with a themed placeholder. Used for heroes, posters
/// and avatars (all stored as absolute URLs, like the web app).
struct RemoteImage: View {
    let urlString: String?
    var contentMode: ContentMode = .fill

    var body: some View {
        if let urlString, let url = URL(string: urlString) {
            AsyncImage(url: url) { phase in
                switch phase {
                case .success(let image):
                    image.resizable().aspectRatio(contentMode: contentMode)
                case .failure:
                    placeholder
                case .empty:
                    placeholder.overlay(ProgressView().tint(Theme.muted))
                @unknown default:
                    placeholder
                }
            }
        } else {
            placeholder
        }
    }

    private var placeholder: some View {
        Theme.faint.overlay(
            Image(systemName: "film")
                .foregroundStyle(Theme.muted.opacity(0.5))
                .font(.system(size: 28))
        )
    }
}

/// Circular avatar with initials fallback.
struct Avatar: View {
    let urlString: String?
    let name: String
    var size: CGFloat = 40

    var body: some View {
        Group {
            if let urlString, let url = URL(string: urlString) {
                AsyncImage(url: url) { image in
                    image.resizable().aspectRatio(contentMode: .fill)
                } placeholder: {
                    initials
                }
            } else {
                initials
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().strokeBorder(Theme.line, lineWidth: 1))
    }

    private var initials: some View {
        Theme.accentSoft.overlay(
            Text(String(name.prefix(1)).uppercased())
                .font(Theme.display(size * 0.42))
                .foregroundStyle(Theme.accentBright)
        )
    }
}

// MARK: - Chips & pills

struct Pill: View {
    let text: String
    var color: Color = Theme.accent

    var body: some View {
        Text(text.uppercased())
            .font(Theme.body(11, .bold))
            .tracking(0.6)
            .foregroundStyle(color)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(color.opacity(0.14), in: Capsule())
    }
}

// MARK: - Wordmark

/// The stacked, poster-style brand wordmark ("THE MYSTICAL / UNIVERSE").
struct Wordmark: View {
    var size: CGFloat = 30

    var body: some View {
        VStack(spacing: size * 0.04) {
            Text("THE MYSTICAL")
                .font(Theme.display(size * 0.6))
                .tracking(size * 0.18)
            Text("UNIVERSE")
                .font(Theme.display(size))
                .tracking(size * 0.1)
        }
        .foregroundStyle(Theme.snow)
        .multilineTextAlignment(.center)
    }
}

// MARK: - Character-count ring

/// X-style circular remaining-character indicator for the composer.
struct CharRing: View {
    let count: Int
    let max: Int
    var body: some View {
        let pct = Swift.min(Double(count) / Double(max), 1)
        let remaining = max - count
        let color: Color = remaining < 0 ? .red : (remaining <= 200 ? Theme.gold : Theme.accent)
        ZStack {
            Circle().stroke(Theme.line, lineWidth: 2.5)
            Circle().trim(from: 0, to: pct)
                .stroke(color, style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if remaining <= 200 {
                Text("\(remaining)").font(.system(size: 9)).monospacedDigit()
                    .foregroundStyle(remaining < 0 ? .red : Theme.muted)
            }
        }
        .frame(width: 24, height: 24)
    }
}

// MARK: - Image zoom

/// Full-screen, pinch-to-zoom image viewer.
struct ZoomableImageView: View {
    let urlString: String
    @Environment(\.dismiss) private var dismiss
    @State private var scale: CGFloat = 1

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            RemoteImage(urlString: urlString, contentMode: .fit)
                .scaleEffect(scale)
                .gesture(MagnificationGesture().onChanged { scale = max(1, $0) }.onEnded { _ in withAnimation { scale = max(1, scale) } })
            VStack {
                HStack {
                    Spacer()
                    Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.system(size: 28)).foregroundStyle(.white.opacity(0.8)) }
                        .padding()
                }
                Spacer()
            }
        }
        .onTapGesture(count: 2) { withAnimation { scale = scale > 1 ? 1 : 2.5 } }
    }
}

private struct ZoomTap: ViewModifier {
    let urlString: String?
    @State private var show = false
    func body(content: Content) -> some View {
        content
            .onTapGesture { if urlString != nil { show = true } }
            .fullScreenCover(isPresented: $show) { if let urlString { ZoomableImageView(urlString: urlString) } }
    }
}

extension View {
    /// Makes an image tappable to open a full-screen zoom viewer.
    func zoomable(_ urlString: String?) -> some View { modifier(ZoomTap(urlString: urlString)) }
}

// MARK: - Linkified text

/// Renders body text with @mentions and #hashtags highlighted in the accent.
struct LinkifiedText: View {
    let raw: String
    var size: CGFloat = 14
    init(_ raw: String, size: CGFloat = 14) { self.raw = raw; self.size = size }

    var body: some View {
        Text(attributed).font(Theme.body(size)).foregroundStyle(Theme.snow)
    }

    private var attributed: AttributedString {
        var attr = AttributedString(raw)
        let pattern = "[@#][A-Za-z0-9_]{2,30}"
        guard let re = try? NSRegularExpression(pattern: pattern) else { return attr }
        let ns = raw as NSString
        for m in re.matches(in: raw, range: NSRange(location: 0, length: ns.length)).reversed() {
            if let r = Range(m.range, in: raw), let ar = Range(r, in: attr) {
                attr[ar].foregroundColor = Theme.accentBright
                attr[ar].font = Theme.body(size, .semibold)
            }
        }
        return attr
    }
}

// MARK: - Section header

struct SectionHeader: View {
    let title: String
    var body: some View {
        Text(title)
            .font(Theme.display(20))
            .foregroundStyle(Theme.snow)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Error / empty states

struct ErrorState: View {
    let message: String
    var retry: (() -> Void)?

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "exclamationmark.triangle")
                .font(.system(size: 30))
                .foregroundStyle(Theme.muted)
            Text(message)
                .font(Theme.body(14))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
            if let retry {
                Button("Try again", action: retry)
                    .font(Theme.body(14, .semibold))
                    .foregroundStyle(Theme.accent)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(40)
    }
}

extension View {
    /// Standard screen background.
    func appBackground() -> some View {
        background(Theme.night.ignoresSafeArea())
    }
}

extension Date {
    /// "3h", "2d", "Jun 4" relative-ish stamp for feeds.
    var shortRelative: String {
        let now = Date()
        let secs = now.timeIntervalSince(self)
        if secs < 60 { return "now" }
        if secs < 3600 { return "\(Int(secs / 60))m" }
        if secs < 86_400 { return "\(Int(secs / 3600))h" }
        if secs < 604_800 { return "\(Int(secs / 86_400))d" }
        let f = DateFormatter()
        f.dateFormat = "MMM d"
        return f.string(from: self)
    }
}
