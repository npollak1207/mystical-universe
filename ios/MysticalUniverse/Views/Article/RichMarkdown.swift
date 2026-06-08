import SwiftUI

/// Block-level Markdown renderer mirroring the web `markdown.tsx`: headings,
/// blockquotes, bullet/numbered lists, fenced code, GFM tables, horizontal
/// rules, `:::callouts`, images, bare YouTube/Vimeo embeds, and `||spoilers||`,
/// with inline bold/italic/code/links. Honors an article accent + body font.
struct MarkdownBody: View {
    let text: String
    var accent: Color = Theme.accent
    var bodyDesign: Font.Design = .default
    var dropCap: Bool = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { idx, block in
                view(for: block, isFirst: idx == 0)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Block model

    enum Block: Hashable {
        case heading(String, Int)
        case paragraph(String)
        case bullets([String])
        case ordered([String])
        case quote([String])
        case code(String)
        case table(header: [String], rows: [[String]])
        case callout(String, String)   // kind, text
        case image(String)
        case youtube(String)           // video id
        case rule
        case spoiler(String)
    }

    @ViewBuilder
    private func view(for block: Block, isFirst: Bool) -> some View {
        switch block {
        case .heading(let s, let level):
            Text(inline(s))
                .font(.system(size: level <= 1 ? 25 : level == 2 ? 21 : 18, weight: .bold, design: bodyDesign))
                .foregroundStyle(Theme.snow).padding(.top, 4)
        case .paragraph(let s):
            if dropCap && isFirst { dropCapParagraph(s) }
            else { Text(inline(s)).font(.system(size: 17, design: bodyDesign)).foregroundStyle(Theme.snow).lineSpacing(5) }
        case .bullets(let items):
            VStack(alignment: .leading, spacing: 6) {
                ForEach(items, id: \.self) { item in
                    HStack(alignment: .top, spacing: 8) {
                        Text("•").foregroundStyle(accent)
                        Text(inline(item)).foregroundStyle(Theme.snow)
                    }.font(.system(size: 17, design: bodyDesign))
                }
            }
        case .ordered(let items):
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(items.enumerated()), id: \.offset) { i, item in
                    HStack(alignment: .top, spacing: 8) {
                        Text("\(i + 1).").foregroundStyle(accent).monospacedDigit()
                        Text(inline(item)).foregroundStyle(Theme.snow)
                    }.font(.system(size: 17, design: bodyDesign))
                }
            }
        case .quote(let lines):
            Text(inline(lines.joined(separator: "\n")))
                .font(.system(size: 17, design: bodyDesign)).italic().foregroundStyle(Theme.muted)
                .padding(.leading, 14)
                .overlay(Rectangle().fill(accent).frame(width: 3), alignment: .leading)
        case .code(let code):
            ScrollView(.horizontal, showsIndicators: false) {
                Text(code).font(.system(size: 14, design: .monospaced)).foregroundStyle(Theme.snow)
                    .padding(12)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.black.opacity(0.4), in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Theme.line, lineWidth: 1))
        case .table(let header, let rows):
            tableView(header: header, rows: rows)
        case .callout(let kind, let body):
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: calloutIcon(kind)).foregroundStyle(accent)
                Text(inline(body)).font(.system(size: 15, design: bodyDesign)).foregroundStyle(Theme.snow)
            }
            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
        case .image(let url):
            RemoteImage(urlString: url).frame(maxWidth: .infinity).frame(maxHeight: 260)
                .clipShape(RoundedRectangle(cornerRadius: 10))
        case .youtube(let id):
            YouTubeCard(videoId: id)
        case .rule:
            Rectangle().fill(Theme.line).frame(height: 1).padding(.vertical, 4)
        case .spoiler(let s):
            SpoilerText(text: s, design: bodyDesign)
        }
    }

    private func dropCapParagraph(_ s: String) -> some View {
        let first = String(s.prefix(1))
        let rest = String(s.dropFirst())
        return (Text(first).font(.system(size: 52, weight: .heavy, design: bodyDesign)).foregroundStyle(accent)
                + Text(inline(rest)))
            .font(.system(size: 17, design: bodyDesign)).foregroundStyle(Theme.snow).lineSpacing(5)
    }

    private func tableView(header: [String], rows: [[String]]) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                ForEach(Array(header.enumerated()), id: \.offset) { _, h in
                    Text(h).font(.system(size: 13, weight: .bold)).foregroundStyle(Theme.snow)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(8)
                }
            }
            .background(Theme.panel2)
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 0) {
                    ForEach(Array(row.enumerated()), id: \.offset) { _, cell in
                        Text(inline(cell)).font(.system(size: 13)).foregroundStyle(Theme.snow)
                            .frame(maxWidth: .infinity, alignment: .leading).padding(8)
                    }
                }
                Divider().overlay(Theme.line)
            }
        }
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Theme.line, lineWidth: 1))
    }

    private func calloutIcon(_ kind: String) -> String {
        switch kind.lowercased() {
        case "warning", "caution": return "exclamationmark.triangle.fill"
        case "tip", "success": return "lightbulb.fill"
        case "danger": return "xmark.octagon.fill"
        default: return "info.circle.fill"
        }
    }

    private func inline(_ s: String) -> AttributedString {
        // Strip spoiler markers inline (block-level spoilers handled separately).
        let cleaned = s.replacingOccurrences(of: "||", with: "")
        return (try? AttributedString(markdown: cleaned, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)))
            ?? AttributedString(cleaned)
    }

    // MARK: Parsing

    private var blocks: [Block] {
        var out: [Block] = []
        let lines = text.components(separatedBy: "\n")
        var i = 0
        func isYouTube(_ s: String) -> String? {
            guard s.hasPrefix("http"), s.contains("youtu") else { return nil }
            if let r = s.range(of: "v=") { return String(s[r.upperBound...].prefix(11)) }
            if let r = s.range(of: "youtu.be/") { return String(s[r.upperBound...].prefix(11)) }
            return nil
        }
        while i < lines.count {
            let raw = lines[i]
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.isEmpty { i += 1; continue }

            if line.hasPrefix("```") {                              // code fence
                var code: [String] = []; i += 1
                while i < lines.count && !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("```") { code.append(lines[i]); i += 1 }
                i += 1; out.append(.code(code.joined(separator: "\n"))); continue
            }
            if line.hasPrefix(":::") {                              // callout
                let kind = line.replacingOccurrences(of: ":", with: "").trimmingCharacters(in: .whitespaces)
                var body: [String] = []; i += 1
                while i < lines.count && !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix(":::") { body.append(lines[i]); i += 1 }
                i += 1; out.append(.callout(kind.isEmpty ? "note" : kind, body.joined(separator: " "))); continue
            }
            if line.hasPrefix("|") && line.hasSuffix("|") {         // table
                var tbl: [String] = []
                while i < lines.count && lines[i].trimmingCharacters(in: .whitespaces).hasPrefix("|") { tbl.append(lines[i].trimmingCharacters(in: .whitespaces)); i += 1 }
                let parsed = tbl.map { row in row.split(separator: "|", omittingEmptySubsequences: true).map { $0.trimmingCharacters(in: .whitespaces) } }
                if parsed.count >= 2 {
                    let header = parsed[0]
                    let rows = Array(parsed.dropFirst(2))   // drop header + separator
                    out.append(.table(header: header, rows: rows))
                }
                continue
            }
            if line == "---" || line == "***" || line == "___" { out.append(.rule); i += 1; continue }
            if line.hasPrefix("# ") { out.append(.heading(String(line.dropFirst(2)), 1)); i += 1; continue }
            if line.hasPrefix("## ") { out.append(.heading(String(line.dropFirst(3)), 2)); i += 1; continue }
            if line.hasPrefix("### ") { out.append(.heading(String(line.dropFirst(4)), 3)); i += 1; continue }
            if let vid = isYouTube(line) { out.append(.youtube(vid)); i += 1; continue }
            if line.hasPrefix("![") {                               // standalone image
                if let s = line.range(of: "]("), let e = line.range(of: ")", range: s.upperBound..<line.endIndex) {
                    out.append(.image(String(line[s.upperBound..<e.lowerBound]))); i += 1; continue
                }
            }
            if line.hasPrefix(">") {                                // blockquote group
                var q: [String] = []
                while i < lines.count && lines[i].trimmingCharacters(in: .whitespaces).hasPrefix(">") {
                    q.append(String(lines[i].trimmingCharacters(in: .whitespaces).dropFirst()).trimmingCharacters(in: .whitespaces)); i += 1
                }
                out.append(.quote(q)); continue
            }
            if line.hasPrefix("- ") || line.hasPrefix("* ") {       // bullet group
                var items: [String] = []
                while i < lines.count {
                    let l = lines[i].trimmingCharacters(in: .whitespaces)
                    guard l.hasPrefix("- ") || l.hasPrefix("* ") else { break }
                    items.append(String(l.dropFirst(2))); i += 1
                }
                out.append(.bullets(items)); continue
            }
            if let first = line.first, first.isNumber, line.contains(". ") {   // ordered group
                var items: [String] = []
                while i < lines.count {
                    let l = lines[i].trimmingCharacters(in: .whitespaces)
                    guard let f = l.first, f.isNumber, let dot = l.range(of: ". ") else { break }
                    items.append(String(l[dot.upperBound...])); i += 1
                }
                out.append(.ordered(items)); continue
            }
            if line.hasPrefix("||") && line.hasSuffix("||") && line.count > 4 {
                out.append(.spoiler(String(line.dropFirst(2).dropLast(2)))); i += 1; continue
            }
            out.append(.paragraph(line)); i += 1
        }
        return out
    }
}

/// Tappable spoiler that blurs until revealed.
struct SpoilerText: View {
    let text: String
    var design: Font.Design = .default
    @State private var revealed = false
    var body: some View {
        Text(text).font(.system(size: 17, design: design)).foregroundStyle(Theme.snow)
            .blur(radius: revealed ? 0 : 7)
            .padding(.horizontal, revealed ? 0 : 4)
            .background(revealed ? Color.clear : Theme.panel2, in: RoundedRectangle(cornerRadius: 6))
            .onTapGesture { withAnimation { revealed = true } }
    }
}

/// A YouTube thumbnail that opens the video.
struct YouTubeCard: View {
    let videoId: String
    private var watchURL: URL? {
        let encoded = videoId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? videoId
        return URL(string: "https://www.youtube.com/watch?v=\(encoded)")
    }
    var body: some View {
        Group {
            if let watchURL {
                Link(destination: watchURL) { thumbnail }
            } else {
                thumbnail
            }
        }
    }

    private var thumbnail: some View {
        ZStack {
            RemoteImage(urlString: "https://img.youtube.com/vi/\(videoId)/hqdefault.jpg")
                .frame(maxWidth: .infinity).frame(height: 200).clipped()
            Image(systemName: "play.circle.fill").font(.system(size: 54)).foregroundStyle(.white.opacity(0.9))
        }
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}
