import SwiftUI

/// Full article reader: hero, byline (→ author), review meta, Markdown body,
/// tags (→ tag feed), reactions, bookmark, and a threaded comments section.
struct ArticleDetailView: View {
    @Environment(AuthStore.self) private var auth
    let article: Article

    @State private var reactions = InteractionService.ReactionSummary()
    @State private var bookmarked = false
    @State private var comments: [Comment] = []
    @State private var votes = InteractionService.VoteInfo()
    @State private var newComment = ""
    @State private var replyingTo: Comment?
    @State private var submitting = false
    @State private var progress: CGFloat = 0
    @State private var commentSort: CommentSort = .top

    enum CommentSort: String, CaseIterable { case top = "Top", new = "New" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                RemoteImage(urlString: article.heroImageURL)
                    .frame(height: 220).frame(maxWidth: .infinity).clipped()
                    .zoomable(article.heroImageURL)

                VStack(alignment: .leading, spacing: 14) {
                    if let cat = article.category {
                        NavigationLink(value: cat) { Pill(text: cat.name) }.buttonStyle(.plain)
                    }
                    Text(article.title).font(Theme.display(28)).foregroundStyle(Theme.snow)
                    if let dek = article.dek {
                        Text(dek).font(Theme.body(17)).foregroundStyle(Theme.muted)
                    }
                    byline
                    if article.kind == .review { reviewBox }
                    reactionsBar
                    Divider().overlay(Theme.line)
                    MarkdownBody(text: article.body,
                                 accent: article.theme?.accentColor ?? Theme.accent,
                                 bodyDesign: article.theme?.bodyFontDesign ?? .default,
                                 dropCap: article.theme?.dropCapEnabled ?? false)
                    if !article.tags.isEmpty { tagRow }
                    Divider().overlay(Theme.line)
                    commentsSection
                }
                .padding(16)
                .background(GeometryReader { geo in
                    Color.clear.preference(key: ScrollProgressKey.self,
                        value: -geo.frame(in: .named("articleScroll")).minY / max(1, geo.size.height - 600))
                })
            }
        }
        .coordinateSpace(name: "articleScroll")
        .overlay(alignment: .top) {
            GeometryReader { _ in
                Rectangle().fill(article.theme?.accentColor ?? Theme.accent)
                    .frame(width: UIScreen.main.bounds.width * min(max(progress, 0), 1), height: 2)
            }
            .frame(height: 2)
        }
        .onPreferenceChange(ScrollProgressKey.self) { progress = $0 }
        .appBackground()
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: shareText) { Image(systemName: "square.and.arrow.up").foregroundStyle(Theme.snow) }
                    .accessibilityLabel("Share article")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button { Task { await toggleBookmark() } } label: {
                    Image(systemName: bookmarked ? "bookmark.fill" : "bookmark")
                        .foregroundStyle(bookmarked ? Theme.gold : Theme.snow)
                }
                .accessibilityLabel(bookmarked ? "Remove bookmark" : "Bookmark article")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button(role: .destructive) { Task { await report() } } label: { Label("Report article", systemImage: "flag") }
                } label: { Image(systemName: "ellipsis").foregroundStyle(Theme.snow) }
                .accessibilityLabel("More options")
            }
        }
        .task { await load() }
    }

    private var shareText: String { "\(article.title) — The Mystical Universe" }

    // MARK: Byline / review

    private var byline: some View {
        Group {
            if let author = article.author {
                NavigationLink(value: author) { bylineContent(author) }.buttonStyle(.plain)
            } else {
                bylineContent(nil)
            }
        }
    }

    private func bylineContent(_ author: Profile?) -> some View {
        HStack(spacing: 10) {
            Avatar(urlString: author?.avatarURL, name: author?.displayName ?? "?", size: 36)
                .accessibilityLabel("\(author?.displayName ?? "Author")'s avatar")
            VStack(alignment: .leading, spacing: 2) {
                Text(author?.displayName ?? "Unknown").font(Theme.body(14, .semibold)).foregroundStyle(Theme.snow)
                Text("\(article.readingMinutes) min read · \(article.viewCount) views")
                    .font(Theme.body(12)).foregroundStyle(Theme.muted)
            }
            Spacer()
        }
    }

    private var reviewBox: some View {
        HStack(spacing: 16) {
            VStack {
                Text(article.reviewScore.map { String(format: "%.1f", $0) } ?? "–")
                    .font(Theme.display(30)).foregroundStyle(Theme.gold)
                Text("/ 10").font(Theme.body(11)).foregroundStyle(Theme.muted)
            }
            if let verdict = article.reviewVerdict {
                Text(verdict).font(Theme.body(14)).foregroundStyle(Theme.snow)
            }
            Spacer()
        }
        .padding(14).cardSurface()
    }

    // MARK: Reactions / tags

    private var reactionsBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(ReactionKind.allCases, id: \.self) { kind in
                    let mine = reactions.mine.contains(kind)
                    Button { Task { await toggleReaction(kind) } } label: {
                        HStack(spacing: 5) {
                            Text(kind.emoji)
                            if let n = reactions.counts[kind], n > 0 {
                                Text("\(n)").font(Theme.body(13, .semibold))
                            }
                        }
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background(mine ? AnyShapeStyle(Theme.accentSoft) : AnyShapeStyle(Theme.panel2), in: Capsule())
                        .overlay(Capsule().strokeBorder(mine ? Theme.accent : Theme.line, lineWidth: 1))
                        .foregroundStyle(Theme.snow)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(kind.label) reaction")
                    .accessibilityValue("\(reactions.counts[kind] ?? 0)")
                    .accessibilityHint(mine ? "Remove your reaction" : "Add reaction")
                }
            }
        }
    }

    private var tagRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(article.tags) { tag in
                    NavigationLink(value: tag) {
                        Text("#\(tag.name)")
                            .font(Theme.body(12, .medium)).foregroundStyle(Theme.accentBright)
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(Theme.accentSoft, in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    // MARK: Comments

    private var topLevel: [Comment] {
        let roots = comments.filter { $0.parentId == nil }
        switch commentSort {
        case .new: return roots.sorted { $0.createdAt > $1.createdAt }
        case .top: return roots.sorted { (votes.counts[$0.id] ?? 0) > (votes.counts[$1.id] ?? 0) }
        }
    }
    private func replies(to id: UUID) -> [Comment] { comments.filter { $0.parentId == id }.sorted { $0.createdAt < $1.createdAt } }

    private var commentsSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                SectionHeader(title: "Comments (\(comments.count))")
                Picker("", selection: $commentSort) {
                    ForEach(CommentSort.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented).frame(width: 120)
            }
            composer
            if topLevel.isEmpty {
                Text("Be the first to comment.").font(Theme.body(13)).foregroundStyle(Theme.muted)
            }
            ForEach(topLevel) { comment in
                commentRow(comment)
                ForEach(replies(to: comment.id)) { reply in
                    commentRow(reply, isReply: true).padding(.leading, 28)
                }
            }
        }
    }

    private func commentRow(_ comment: Comment, isReply: Bool = false) -> some View {
        CommentRow(comment: comment,
                   voteCount: votes.counts[comment.id] ?? 0,
                   voted: votes.mine.contains(comment.id),
                   isOwn: comment.authorId == auth.userId,
                   onVote: { Task { await toggleVote(comment) } },
                   onReply: { replyingTo = comment },
                   onEdit: { newBody in Task { await editComment(comment, body: newBody) } },
                   onDelete: { Task { await deleteComment(comment) } },
                   onReport: { Task { await reportComment(comment) } })
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let replyingTo {
                HStack {
                    Text("Replying to @\(replyingTo.author?.username ?? "…")")
                        .font(Theme.body(12)).foregroundStyle(Theme.accent)
                    Spacer()
                    Button("Cancel") { self.replyingTo = nil }.font(Theme.body(12)).foregroundStyle(Theme.muted)
                }
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField("Add a comment…", text: $newComment, axis: .vertical)
                    .font(Theme.body(14)).foregroundStyle(Theme.snow)
                    .padding(10)
                    .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Theme.line, lineWidth: 1))
                Button { Task { await submit() } } label: {
                    Image(systemName: "paperplane.fill").foregroundStyle(.white)
                        .padding(10).background(Theme.brandGradient, in: Circle())
                }
                .disabled(submitting || newComment.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .accessibilityLabel("Post comment")
            }
        }
    }

    // MARK: Loading + actions

    private func load() async {
        await ContentService.recordView(slug: article.slug)
        async let r = try? InteractionService.reactions(articleId: article.id, userId: auth.userId)
        async let c = try? InteractionService.comments(articleId: article.id)
        reactions = await r ?? InteractionService.ReactionSummary()
        comments = await c ?? []
        if let uid = auth.userId {
            bookmarked = (try? await InteractionService.isBookmarked(articleId: article.id, userId: uid)) ?? false
        }
        votes = (try? await InteractionService.commentVotes(commentIds: comments.map(\.id), userId: auth.userId)) ?? InteractionService.VoteInfo()
    }

    private func toggleReaction(_ kind: ReactionKind) async {
        guard let uid = auth.userId else { return }
        let had = reactions.mine.contains(kind)
        if had { reactions.mine.remove(kind); reactions.counts[kind, default: 1] -= 1 }
        else { reactions.mine.insert(kind); reactions.counts[kind, default: 0] += 1 }
        _ = try? await InteractionService.toggleReaction(articleId: article.id, authorId: article.authorId, userId: uid, kind: kind)
    }

    private func toggleBookmark() async {
        guard let uid = auth.userId else { return }
        bookmarked.toggle()
        _ = try? await InteractionService.toggleBookmark(articleId: article.id, userId: uid)
    }

    private func toggleVote(_ comment: Comment) async {
        guard let uid = auth.userId else { return }
        let voted = votes.mine.contains(comment.id)
        if voted { votes.mine.remove(comment.id); votes.counts[comment.id, default: 1] -= 1 }
        else { votes.mine.insert(comment.id); votes.counts[comment.id, default: 0] += 1 }
        _ = try? await InteractionService.toggleCommentVote(commentId: comment.id, userId: uid)
    }

    private func submit() async {
        guard let uid = auth.userId else { return }
        let body = newComment.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        submitting = true
        defer { submitting = false }
        _ = try? await InteractionService.addComment(
            articleId: article.id, articleAuthorId: article.authorId, userId: uid,
            body: body, parentId: replyingTo?.id, parentAuthorId: replyingTo?.authorId
        )
        newComment = ""; replyingTo = nil
        await reloadComments(uid: uid)
    }

    private func reloadComments(uid: UUID?) async {
        comments = (try? await InteractionService.comments(articleId: article.id)) ?? comments
        votes = (try? await InteractionService.commentVotes(commentIds: comments.map(\.id), userId: uid)) ?? votes
    }

    private func editComment(_ comment: Comment, body: String) async {
        try? await InteractionService.editComment(id: comment.id, body: body)
        await reloadComments(uid: auth.userId)
    }
    private func deleteComment(_ comment: Comment) async {
        try? await InteractionService.deleteComment(id: comment.id)
        await reloadComments(uid: auth.userId)
    }
    private func reportComment(_ comment: Comment) async {
        guard let uid = auth.userId else { return }
        try? await InteractionService.reportComment(commentId: comment.id, reporterId: uid, reason: "Reported from iOS")
    }
    private func report() async {
        guard let uid = auth.userId else { return }
        try? await InteractionService.reportArticle(articleId: article.id, reporterId: uid, reason: "Reported from iOS")
    }
}

private struct ScrollProgressKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

// MARK: - Comment row

struct CommentRow: View {
    let comment: Comment
    let voteCount: Int
    let voted: Bool
    var isOwn: Bool = false
    let onVote: () -> Void
    let onReply: () -> Void
    var onEdit: ((String) -> Void)?
    var onDelete: (() -> Void)?
    var onReport: (() -> Void)?
    @State private var editing = false
    @State private var draft = ""

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Avatar(urlString: comment.author?.avatarURL, name: comment.author?.displayName ?? "?", size: 32)
                .accessibilityLabel("\(comment.author?.displayName ?? "User")'s avatar")
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(comment.author?.displayName ?? "User").font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow)
                    Text("· \(comment.createdAt.shortRelative)").font(Theme.body(12)).foregroundStyle(Theme.muted)
                    if comment.edited == true { Text("· edited").font(Theme.body(11)).foregroundStyle(Theme.muted) }
                    Spacer()
                    menu
                }
                if editing {
                    HStack {
                        TextField("Edit…", text: $draft, axis: .vertical)
                            .font(Theme.body(14)).foregroundStyle(Theme.snow)
                            .padding(8).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 8))
                        Button("Save") { onEdit?(draft); editing = false }.font(Theme.body(13, .semibold)).foregroundStyle(Theme.accent)
                    }
                } else {
                    LinkifiedText(comment.body)
                }
                HStack(spacing: 18) {
                    Button(action: onVote) {
                        Label("\(voteCount)", systemImage: voted ? "arrow.up.circle.fill" : "arrow.up.circle")
                            .foregroundStyle(voted ? Theme.accent : Theme.muted)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(voted ? "Remove upvote" : "Upvote")
                    .accessibilityValue("\(voteCount) votes")
                    Button("Reply", action: onReply).foregroundStyle(Theme.muted)
                }
                .font(Theme.body(12))
                .padding(.top, 2)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 8)
    }

    private var menu: some View {
        Menu {
            if isOwn {
                Button { draft = comment.body; editing = true } label: { Label("Edit", systemImage: "pencil") }
                Button(role: .destructive) { onDelete?() } label: { Label("Delete", systemImage: "trash") }
            } else {
                Button(role: .destructive) { onReport?() } label: { Label("Report", systemImage: "flag") }
            }
        } label: {
            Image(systemName: "ellipsis").font(Theme.body(12)).foregroundStyle(Theme.muted)
        }
        .accessibilityLabel("Comment options")
    }
}
