import SwiftUI

/// A compact emoji picker (curated set) that inserts into the composer.
struct EmojiPickerView: View {
    @Environment(\.dismiss) private var dismiss
    let onPick: (String) -> Void
    private let columns = Array(repeating: GridItem(.flexible()), count: 8)

    private let emojis = [
        "😀","😂","🤣","😊","😍","🥰","😎","🤩","😭","😱","🤯","😡","🥳","😴","🤔","🙄",
        "👍","👎","👏","🙌","🙏","💪","🔥","✨","⭐️","🌟","💯","❤️","🧡","💜","🖤","💔",
        "🎬","🍿","📺","🎥","🎞️","🏆","🎭","👻","👽","🤖","💀","😈","🦸","🦹","🧙","🐉",
        "😬","😅","😏","🤝","💬","🗣️","👀","🎉","🎊","💥","⚡️","🌈","🚀","🛸","🎇","🥹",
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(Array(emojis.enumerated()), id: \.offset) { _, e in
                        Button { onPick(e); dismiss() } label: { Text(e).font(.system(size: 30)) }
                    }
                }
                .padding(16)
            }
            .appBackground()
            .navigationTitle("Emoji").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
        }
    }
}
