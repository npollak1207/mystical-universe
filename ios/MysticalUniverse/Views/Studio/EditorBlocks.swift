import SwiftUI

/// One insertable block, mirroring the web editor's slash-command palette.
struct EditorBlock: Identifiable, Hashable {
    let id = UUID()
    let title: String
    let icon: String
    let group: String
    let snippet: String
}

enum EditorBlocks {
    static let groups = ["Text", "Movies & TV", "Media", "Structure"]

    static let all: [EditorBlock] = [
        // Text
        .init(title: "Heading", icon: "H2", group: "Text", snippet: "\n## Heading\n"),
        .init(title: "Subheading", icon: "H3", group: "Text", snippet: "\n### Subheading\n"),
        .init(title: "Text", icon: "¶", group: "Text", snippet: "\nA paragraph of body text.\n"),
        .init(title: "Bullet list", icon: "•", group: "Text", snippet: "\n- First item\n- Second item\n"),
        .init(title: "Numbered", icon: "1.", group: "Text", snippet: "\n1. First item\n2. Second item\n"),
        .init(title: "Quote", icon: "❝", group: "Text", snippet: "\n> A memorable quote.\n"),
        // Movies & TV
        .init(title: "Title card", icon: "🎬", group: "Movies & TV", snippet: "\n:::titlecard\nname: Movie or show\nposter: \nrating: \nmeta: \nhref: \n:::\n"),
        .init(title: "Rating", icon: "★", group: "Movies & TV", snippet: "\n:::rating 8/10\n:::\n"),
        .init(title: "Pros & cons", icon: "±", group: "Movies & TV", snippet: "\n:::proscons\n+ A strength\n+ Another strength\n- A weakness\n:::\n"),
        .init(title: "Where to watch", icon: "📺", group: "Movies & TV", snippet: "\n:::watch Netflix, Max\n:::\n"),
        .init(title: "Trailer", icon: "▶", group: "Movies & TV", snippet: "\n\nhttps://www.youtube.com/watch?v=\n\n"),
        .init(title: "Ranked entry", icon: "#", group: "Movies & TV", snippet: "\n## 1. First pick\n"),
        // Media
        .init(title: "Image", icon: "🖼", group: "Media", snippet: "\n![](https://)\n"),
        .init(title: "Video", icon: "🎞", group: "Media", snippet: "\n\nhttps://www.youtube.com/watch?v=\n\n"),
        .init(title: "Gallery", icon: "▦", group: "Media", snippet: "\n:::gallery\n![](https://)\n![](https://)\n:::\n"),
        .init(title: "Embed", icon: "❖", group: "Media", snippet: "\n:::embed url=\n:::\n"),
        // Structure
        .init(title: "Callout", icon: "✦", group: "Structure", snippet: "\n:::note\nSomething worth highlighting.\n:::\n"),
        .init(title: "Columns", icon: "▥", group: "Structure", snippet: "\n:::columns\n:::col\nLeft column\n:::col\nRight column\n:::\n"),
        .init(title: "Table", icon: "▦", group: "Structure", snippet: "\n| Column | Column |\n| --- | --- |\n| Cell | Cell |\n"),
        .init(title: "Code", icon: "</>", group: "Structure", snippet: "\n```\ncode\n```\n"),
        .init(title: "Divider", icon: "—", group: "Structure", snippet: "\n---\n"),
        .init(title: "Footnote", icon: "†", group: "Structure", snippet: "[^1]\n\n[^1]: Your note here.\n"),
        .init(title: "Button", icon: "⬢", group: "Structure", snippet: "\n:::button label=\"Watch now\" href=/watch style=primary\n:::\n"),
        .init(title: "Accordion", icon: "▸", group: "Structure", snippet: "\n:::details A question or section\nHidden content goes here.\n:::\n"),
        .init(title: "Pull-quote", icon: "❞", group: "Structure", snippet: "\n:::pullquote by=\"Source\"\nA striking line worth pulling out.\n:::\n"),
        .init(title: "Spacer", icon: "⇕", group: "Structure", snippet: "\n:::spacer size=md\n:::\n"),
    ]
}

/// The "Insert block" palette — a grouped, searchable list of every block.
struct InsertBlockSheet: View {
    @Environment(\.dismiss) private var dismiss
    let onInsert: (String) -> Void
    @State private var query = ""

    private func items(in group: String) -> [EditorBlock] {
        EditorBlocks.all.filter {
            $0.group == group && (query.isEmpty || $0.title.localizedCaseInsensitiveContains(query))
        }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(EditorBlocks.groups, id: \.self) { group in
                    if !items(in: group).isEmpty {
                        Section(group) {
                            ForEach(items(in: group)) { block in
                                Button { onInsert(block.snippet); dismiss() } label: {
                                    HStack(spacing: 12) {
                                        Text(block.icon).font(.system(size: 15, weight: .bold))
                                            .frame(width: 30, height: 30)
                                            .background(Theme.accentSoft, in: RoundedRectangle(cornerRadius: 7))
                                            .foregroundStyle(Theme.accentBright)
                                        Text(block.title).font(Theme.body(15)).foregroundStyle(Theme.snow)
                                        Spacer()
                                    }
                                }
                                .listRowBackground(Theme.panel)
                            }
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Insert block").navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Search blocks")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
        }
    }
}
