import SwiftUI
import PhotosUI

/// The social feed: latest posts with like + reply counts, and a composer.
struct FeedView: View {
    enum Scope: String, CaseIterable { case latest = "Latest", following = "Following" }

    @Environment(AuthStore.self) private var auth
    @State private var posts: [Post] = []
    @State private var likedIds: Set<UUID> = []
    @State private var state: Loadable<Void> = .idle
    @State private var showingComposer = false
    @State private var showingWriteArticle = false
    @State private var scope: Scope = .latest
    @State private var showMenu = false
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                switch state {
                case .idle, .loading:
                    ProgressView().tint(Theme.accent)
                case .failed(let message):
                    ErrorState(message: message) { Task { await load() } }
                case .loaded:
                    list
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .appBackground()
            .navigationTitle("Home")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { withAnimation(.easeInOut(duration: 0.25)) { showMenu = true } } label: {
                        Avatar(urlString: auth.profile?.avatarURL, name: auth.profile?.displayName ?? "?", size: 30)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Menu")
                    .accessibilityHint("Opens the side menu")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button { showingComposer = true } label: { Label("New post", systemImage: "bubble.left") }
                        Button { showingWriteArticle = true } label: { Label("Write article", systemImage: "doc.text") }
                    } label: { Image(systemName: "square.and.pencil") }
                    .accessibilityLabel("Create")
                    .accessibilityHint("New post or article")
                }
            }
            .appDestinations()
        }
        .overlay { SideMenu(isOpen: $showMenu, path: $path) }
        .task { if case .idle = state { await load() } }
        .sheet(isPresented: $showingComposer) {
            ComposerView { await load() }
        }
        .sheet(isPresented: $showingWriteArticle) {
            WriteView(existing: nil) {}
        }
    }

    private var list: some View {
        ScrollView {
            Picker("", selection: $scope) {
                ForEach(Scope.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, 16).padding(.top, 8)
            .onChange(of: scope) { _, _ in Task { await load() } }

            LazyVStack(spacing: 0) {
                if posts.isEmpty {
                    Text(scope == .following ? "Follow people to see their posts here." : "No posts yet.")
                        .font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 40)
                }
                ForEach(posts) { post in
                    NavigationLink(value: post) {
                        PostRow(
                            post: post,
                            isLiked: likedIds.contains(post.id),
                            onLike: { Task { await toggleLike(post) } }
                        )
                    }
                    .buttonStyle(.plain)
                    Divider().overlay(Theme.line)
                }
            }
        }
        .refreshable { await load() }
    }

    private func load() async {
        if case .loaded = state {} else { state = .loading }
        do {
            switch scope {
            case .latest:
                posts = try await FeedService.latestPosts()
            case .following:
                posts = auth.userId != nil ? try await SocialService.followingPosts(userId: auth.userId!) : []
            }
            if let uid = auth.userId {
                let hidden = (try? await PostExtrasService.hiddenAuthorIds(userId: uid)) ?? []
                if !hidden.isEmpty { posts = posts.filter { !hidden.contains($0.authorId) } }
                likedIds = (try? await FeedService.likedPostIds(userId: uid, in: posts.map(\.id))) ?? []
            }
            state = .loaded(())
        } catch {
            state = .failed(error.localizedDescription)
        }
    }

    private func toggleLike(_ post: Post) async {
        guard let uid = auth.userId else { return }
        let liked = likedIds.contains(post.id)
        do {
            if liked {
                try await FeedService.unlike(postId: post.id, userId: uid)
                likedIds.remove(post.id)
            } else {
                try await FeedService.like(postId: post.id, userId: uid)
                likedIds.insert(post.id)
            }
        } catch { /* optimistic — leave state on error */ }
    }

    private func createPost(_ body: String, pollOptions: [String]) async {
        guard let uid = auth.userId else { return }
        if pollOptions.count >= 2 {
            if let id = try? await FeedService.createPostReturningId(authorId: uid, body: body) {
                try? await PostExtrasService.createPoll(postId: id, options: pollOptions)
            }
        } else {
            try? await FeedService.createPost(authorId: uid, body: body)
        }
        await load()
    }
}

// MARK: - Reposted (quoted) post card

struct RepostedCard: View {
    let reposted: RepostedPost
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Avatar(urlString: reposted.author?.avatarURL, name: reposted.author?.displayName ?? "?", size: 20)
                Text(reposted.author?.displayName ?? "Someone").font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow)
                if let u = reposted.author?.username { Text("@\(u)").font(Theme.body(12)).foregroundStyle(Theme.muted) }
            }
            if !reposted.body.isEmpty {
                Text(reposted.body).font(Theme.body(14)).foregroundStyle(Theme.snow).lineLimit(5)
            }
            if let img = reposted.imageURL {
                RemoteImage(urlString: img).frame(maxWidth: .infinity).frame(height: 130).clipShape(RoundedRectangle(cornerRadius: 8))
            }
            if let t = reposted.titleName {
                Label(t, systemImage: "film").font(Theme.body(12)).foregroundStyle(Theme.muted)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, lineWidth: 1))
    }
}

// MARK: - Post row

struct PostRow: View {
    @Environment(AuthStore.self) private var auth
    let post: Post
    var isLiked: Bool = false
    var onLike: (() -> Void)?
    @State private var didRepost = false
    @State private var didBookmark = false
    @State private var showQuote = false
    @State private var showEdit = false
    @State private var editDraft = ""

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Avatar(urlString: post.author?.avatarURL, name: post.author?.displayName ?? "?", size: 42)
                .accessibilityLabel("\(post.author?.displayName ?? "Someone")'s avatar")
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    Text(post.author?.displayName ?? "Someone")
                        .font(Theme.body(14, .semibold)).foregroundStyle(Theme.snow)
                    if let u = post.author?.username {
                        Text("@\(u)").font(Theme.body(13)).foregroundStyle(Theme.muted)
                    }
                    Text("· \(post.createdAt.shortRelative)")
                        .font(Theme.body(13)).foregroundStyle(Theme.muted)
                    Spacer()
                    menu
                }
                if post.repostOf != nil {
                    Label("Reposted", systemImage: "arrow.2.squarepath")
                        .font(Theme.body(11)).foregroundStyle(Theme.muted)
                }
                if !post.body.isEmpty {
                    LinkifiedText(post.body, size: 15)
                }
                if let rep = post.reposted { RepostedCard(reposted: rep) }
                if post.isPoll { PollView(post: post) }
                if let images = post.imageURLs, !images.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(images, id: \.self) { img in
                                RemoteImage(urlString: img).frame(width: 200, height: 200).clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                        }
                    }
                } else if let image = post.imageURL {
                    RemoteImage(urlString: image).frame(maxWidth: .infinity).frame(height: 180).clipShape(RoundedRectangle(cornerRadius: 12))
                }
                if post.hasLink {
                    LinkPreviewCard(preview: .init(url: post.linkURL ?? "", title: post.linkTitle ?? (post.linkURL ?? ""),
                                                   description: post.linkDescription ?? "", image: post.linkImage ?? ""))
                }
                if let ref = post.articleRef {
                    NavigationLink(value: ArticleSlugRoute(slug: ref.slug)) {
                        HStack(spacing: 8) {
                            RemoteImage(urlString: ref.heroImageURL).frame(width: 56, height: 42).clipShape(RoundedRectangle(cornerRadius: 6))
                            Text(ref.title).font(Theme.body(13, .medium)).foregroundStyle(Theme.snow).lineLimit(2)
                            Spacer()
                        }.padding(8).cardSurface()
                    }.buttonStyle(.plain)
                }
                if let title = post.attachedTitle {
                    HStack(spacing: 8) {
                        RemoteImage(urlString: title.posterURL)
                            .frame(width: 36, height: 54)
                            .clipShape(RoundedRectangle(cornerRadius: 6))
                        Text(title.name).font(Theme.body(13, .medium)).foregroundStyle(Theme.snow)
                    }
                    .padding(8)
                    .cardSurface()
                }
                if let note = replyScopeNote {
                    Label(note, systemImage: "lock").font(Theme.body(11)).foregroundStyle(Theme.muted)
                }
                actions
            }
        }
        .padding(14)
    }

    private var replyScopeNote: String? {
        switch post.replyScope {
        case "following": return "Accounts the author follows can reply"
        case "mentioned": return "Only mentioned accounts can reply"
        default: return nil
        }
    }

    private var actions: some View {
        HStack(spacing: 22) {
            Label("\(post.replyCount)", systemImage: "bubble.right")
                .accessibilityLabel("\(post.replyCount) replies")
            Button { Task { await repost() } } label: {
                Label("\(post.repostCount + (didRepost ? 1 : 0))", systemImage: "arrow.2.squarepath")
                    .foregroundStyle(didRepost ? Theme.accent : Theme.muted)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(didRepost ? "Reposted" : "Repost")
            .accessibilityHint("\(post.repostCount + (didRepost ? 1 : 0)) reposts")
            Button(action: { onLike?() }) {
                Label("\(post.likeCount)", systemImage: isLiked ? "heart.fill" : "heart")
                    .foregroundStyle(isLiked ? .pink : Theme.muted)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(isLiked ? "Unlike" : "Like")
            .accessibilityHint("\(post.likeCount) likes")
            Button { Task { await bookmark() } } label: {
                Image(systemName: didBookmark ? "bookmark.fill" : "bookmark")
                    .foregroundStyle(didBookmark ? Theme.gold : Theme.muted)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(didBookmark ? "Remove bookmark" : "Bookmark")
            ShareLink(item: shareText) { Image(systemName: "square.and.arrow.up") }
                .foregroundStyle(Theme.muted)
                .accessibilityLabel("Share")
            Spacer()
        }
        .font(Theme.body(13))
        .foregroundStyle(Theme.muted)
        .padding(.top, 2)
    }

    private var shareText: String {
        let who = post.author?.displayName ?? "Someone"
        return post.body.isEmpty ? "\(who) on The Mystical Universe" : "\(post.body)\n— \(who) on The Mystical Universe"
    }

    private var menu: some View {
        Menu {
            Button { Task { await bookmark() } } label: {
                Label(didBookmark ? "Saved" : "Save post", systemImage: didBookmark ? "bookmark.fill" : "bookmark")
            }
            Button { Task { await repost() } } label: { Label("Repost", systemImage: "arrow.2.squarepath") }
            Button { showQuote = true } label: { Label("Quote", systemImage: "quote.bubble") }
            if post.authorId == auth.userId {
                Section {
                    Button { editDraft = post.body; showEdit = true } label: { Label("Edit", systemImage: "pencil") }
                    Button { Task { await pin() } } label: { Label("Pin to profile", systemImage: "pin") }
                    Button(role: .destructive) { Task { await deleteSelf() } } label: { Label("Delete", systemImage: "trash") }
                }
            } else {
                Section {
                    Button(role: .destructive) { Task { await report() } } label: { Label("Report", systemImage: "flag") }
                    Button(role: .destructive) { Task { await mute() } } label: { Label("Mute author", systemImage: "speaker.slash") }
                    Button(role: .destructive) { Task { await block() } } label: { Label("Block author", systemImage: "hand.raised") }
                }
            }
        } label: {
            Image(systemName: "ellipsis").foregroundStyle(Theme.muted).font(Theme.body(13))
        }
        .accessibilityLabel("More options")
        .sheet(isPresented: $showQuote) { ComposerView(quoting: post) {} }
        .sheet(isPresented: $showEdit) { editSheet }
    }

    private var editSheet: some View {
        NavigationStack {
            TextEditor(text: $editDraft).scrollContentBackground(.hidden).padding(16).foregroundStyle(Theme.snow)
                .appBackground().navigationTitle("Edit post").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { showEdit = false } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save") { Task { try? await FeedService.editPost(id: post.id, body: editDraft); showEdit = false } }
                    }
                }
        }
    }

    private func repost() async {
        guard let uid = auth.userId, !didRepost else { return }
        didRepost = true
        try? await PostExtrasService.repost(postId: post.id, userId: uid)
        await Notifier.notify(recipientId: post.authorId, actorId: uid, kind: .reply, postId: post.id)
    }
    private func bookmark() async {
        guard let uid = auth.userId else { return }
        didBookmark = (try? await PostExtrasService.toggleBookmark(postId: post.id, userId: uid)) ?? didBookmark
    }
    private func report() async {
        guard let uid = auth.userId else { return }
        try? await PostExtrasService.report(postId: post.id, reporterId: uid, reason: "Reported from iOS")
    }
    private func mute() async {
        guard let uid = auth.userId else { return }
        try? await PostExtrasService.mute(userId: uid, muted: post.authorId)
    }
    private func block() async {
        guard let uid = auth.userId else { return }
        try? await PostExtrasService.block(userId: uid, blocked: post.authorId)
    }
    private func deleteSelf() async { try? await FeedService.deletePost(id: post.id) }
    private func pin() async {
        guard let uid = auth.userId else { return }
        try? await FeedService.setPinnedPost(userId: uid, postId: post.id)
    }
}

/// Inline poll with live vote bars.
struct PollView: View {
    @Environment(AuthStore.self) private var auth
    let post: Post
    @State private var result = PostExtrasService.PollResult()

    private var options: [PollOption] { (post.pollOptions ?? []).sorted { $0.position < $1.position } }

    var body: some View {
        VStack(spacing: 6) {
            ForEach(options) { option in
                let votes = result.counts[option.id] ?? 0
                let pct = result.total > 0 ? Double(votes) / Double(result.total) : 0
                Button { Task { await vote(option) } } label: {
                    ZStack(alignment: .leading) {
                        GeometryReader { geo in
                            Theme.accentSoft.frame(width: geo.size.width * pct)
                        }
                        HStack {
                            Image(systemName: result.myOption == option.id ? "largecircle.fill.circle" : "circle")
                                .foregroundStyle(Theme.accent).font(.system(size: 13))
                            Text(option.label).font(Theme.body(14)).foregroundStyle(Theme.snow)
                            Spacer()
                            if result.total > 0 { Text("\(Int(pct * 100))%").font(Theme.body(12)).foregroundStyle(Theme.muted) }
                        }
                        .padding(.horizontal, 10).padding(.vertical, 9)
                    }
                    .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 8))
                    .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Theme.line, lineWidth: 1))
                }
                .buttonStyle(.plain)
            }
            if result.total > 0 {
                Text("\(result.total) votes").font(Theme.body(11)).foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .task { result = (try? await PostExtrasService.pollResult(postId: post.id, userId: auth.userId)) ?? result }
    }

    private func vote(_ option: PollOption) async {
        guard let uid = auth.userId else { return }
        try? await PostExtrasService.votePoll(postId: post.id, optionId: option.id, userId: uid)
        result = (try? await PostExtrasService.pollResult(postId: post.id, userId: uid)) ?? result
    }
}

// MARK: - Composer

struct ComposerView: View {
    var quoting: Post? = nil
    var presetTitle: Title? = nil
    let onDone: () async -> Void
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    @State private var text = ""
    @State private var submitting = false
    @State private var pollEnabled = false
    @State private var pollOptions = ["", ""]
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var imageURLs: [String] = []
    @State private var uploading = false
    @State private var attachedTitle: Title?
    @State private var attachedArticle: Article?
    @State private var season = ""
    @State private var episode = ""
    @State private var replyScope = "everyone"
    @State private var scheduleOn = false
    @State private var scheduleAt = Date().addingTimeInterval(3600)
    @State private var linkPreview: PostComposerService.LinkPreview?
    @State private var showTitlePicker = false
    @State private var showArticlePicker = false
    @State private var showGifPicker = false
    @State private var showEmoji = false
    @State private var videoItem: PhotosPickerItem?
    @State private var videoURL: String?
    @State private var mentionHits: [Profile] = []

    private let maxChars = 5000

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let q = quoting {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Quoting @\(q.author?.username ?? "post")").font(Theme.body(11)).foregroundStyle(Theme.muted)
                            Text(q.body).font(Theme.body(13)).foregroundStyle(Theme.snow).lineLimit(3)
                        }.padding(10).cardSurface()
                    }
                    HStack(alignment: .top, spacing: 10) {
                        Avatar(urlString: auth.profile?.avatarURL, name: auth.profile?.displayName ?? "?", size: 40)
                        TextField("What's happening?", text: $text, axis: .vertical)
                            .font(Theme.body(18)).foregroundStyle(Theme.snow).frame(minHeight: 90, alignment: .top)
                            .onChange(of: text) { _, _ in detectLink(); Task { await detectMention() } }
                    }

                    if !mentionHits.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(mentionHits) { p in
                                    Button { applyMention(p) } label: {
                                        HStack(spacing: 6) {
                                            Avatar(urlString: p.avatarURL, name: p.displayName, size: 24)
                                            Text("@\(p.username)").font(Theme.body(13)).foregroundStyle(Theme.snow)
                                        }
                                        .padding(.horizontal, 10).padding(.vertical, 6)
                                        .background(Theme.panel2, in: Capsule())
                                    }.buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    if scheduleOn {
                        DatePicker("Publish at", selection: $scheduleAt)
                            .tint(Theme.accent).foregroundStyle(Theme.snow)
                    }

                    if videoURL != nil {
                        attachmentChip("Video attached", "video") { videoURL = nil; videoItem = nil }
                    }
                    if !imageURLs.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(imageURLs, id: \.self) { url in
                                    RemoteImage(urlString: url).frame(width: 96, height: 96).clipShape(RoundedRectangle(cornerRadius: 8))
                                }
                            }
                        }
                    }
                    if uploading { ProgressView().tint(Theme.accent) }
                    if let lp = linkPreview { LinkPreviewCard(preview: lp) }
                    if let t = attachedTitle { attachmentChip(t.name, "film") { attachedTitle = nil } }
                    if let a = attachedArticle { attachmentChip(a.title, "doc.text") { attachedArticle = nil } }
                    if attachedTitle?.kind == .tv {
                        HStack {
                            TextField("Season", text: $season).keyboardType(.numberPad).frame(width: 80)
                                .padding(8).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 8))
                            TextField("Episode", text: $episode).keyboardType(.numberPad).frame(width: 80)
                                .padding(8).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 8))
                        }.foregroundStyle(Theme.snow)
                    }
                    if pollEnabled { pollEditor }
                }
                .padding(16)
            }
            .appBackground()
            .navigationBarTitleDisplayMode(.inline)
            .scrollDismissesKeyboard(.interactively)
            .toolbar { composerToolbar }
            .safeAreaInset(edge: .bottom) { bottomBar }
            .sheet(isPresented: $showTitlePicker) { TitlePickerView { attachedTitle = $0 } }
            .sheet(isPresented: $showArticlePicker) { ArticlePickerView { attachedArticle = $0 } }
            .sheet(isPresented: $showGifPicker) { GifPickerView { url in imageURLs.append(url) } }
            .sheet(isPresented: $showEmoji) { EmojiPickerView { text += $0 } }
            .onChange(of: photoItems) { _, items in Task { await uploadImages(items) } }
            .onChange(of: videoItem) { _, item in Task { await uploadVideo(item) } }
            .onAppear { if attachedTitle == nil { attachedTitle = presetTitle } }
        }
    }

    private var pollEditor: some View {
        VStack(spacing: 8) {
            ForEach(pollOptions.indices, id: \.self) { i in
                TextField("Option \(i + 1)", text: $pollOptions[i])
                    .padding(10).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 8)).foregroundStyle(Theme.snow)
            }
            if pollOptions.count < 4 {
                Button("Add option") { pollOptions.append("") }
                    .font(Theme.body(13)).foregroundStyle(Theme.accent).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    @ToolbarContentBuilder private var composerToolbar: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) {
            Button("Cancel") { dismiss() }.foregroundStyle(Theme.snow)
        }
        ToolbarItem(placement: .confirmationAction) {
            Button(quoting == nil ? "Post" : "Quote") { Task { await submit() } }
                .font(Theme.body(15, .bold))
                .foregroundStyle(.white)
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
                .tint(Theme.accentBright)
                .opacity(submitting ? 0.6 : 1)
        }
    }

    // X-style toolbar pinned above the keyboard: reply-scope + tool icons + char ring.
    private var bottomBar: some View {
        VStack(spacing: 0) {
            HStack {
                Menu {
                    Button { replyScope = "everyone" } label: { Label("Everyone can reply", systemImage: "globe") }
                    Button { replyScope = "following" } label: { Label("People you follow", systemImage: "person.2") }
                    Button { replyScope = "mentioned" } label: { Label("Only people you mention", systemImage: "at") }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: scopeIcon)
                        Text(scopeLabel).font(Theme.body(13, .semibold))
                    }
                    .foregroundStyle(Theme.accent)
                }
                Spacer()
            }
            .padding(.horizontal, 16).padding(.vertical, 8)

            Divider().overlay(Theme.line)

            HStack(spacing: 12) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 22) {
                        PhotosPicker(selection: $photoItems, maxSelectionCount: 4, matching: .images) { Image(systemName: "photo") }
                            .accessibilityLabel("Add photos")
                        PhotosPicker(selection: $videoItem, matching: .videos) { Image(systemName: "video") }
                            .accessibilityLabel("Add video")
                        Button { showGifPicker = true } label: { Image(systemName: "rectangle.stack.badge.play") }
                            .accessibilityLabel("Add GIF")
                        Button { showEmoji = true } label: { Image(systemName: "face.smiling") }
                            .accessibilityLabel("Add emoji")
                        Button { withAnimation { pollEnabled.toggle() } } label: {
                            Image(systemName: "list.bullet").foregroundStyle(pollEnabled ? Theme.accentBright : Theme.accent)
                        }
                        .accessibilityLabel("Poll")
                        .accessibilityValue(pollEnabled ? "On" : "Off")
                        Button { showTitlePicker = true } label: { Image(systemName: "film") }
                            .accessibilityLabel("Attach title")
                        Button { showArticlePicker = true } label: { Image(systemName: "doc.text") }
                            .accessibilityLabel("Attach article")
                        Button { withAnimation { scheduleOn.toggle() } } label: {
                            Image(systemName: "clock").foregroundStyle(scheduleOn ? Theme.accentBright : Theme.accent)
                        }
                        .accessibilityLabel("Schedule")
                        .accessibilityValue(scheduleOn ? "On" : "Off")
                    }
                    .font(.system(size: 18))
                    .foregroundStyle(Theme.accent)
                    .padding(.vertical, 2)
                }
                CharRing(count: text.count, max: maxChars)
            }
            .padding(.leading, 16).padding(.trailing, 16).padding(.vertical, 10)
        }
        .background(.bar)
    }

    private var scopeLabel: String {
        switch replyScope {
        case "following": return "People you follow can reply"
        case "mentioned": return "Only people you mention"
        default: return "Everyone can reply"
        }
    }
    private var scopeIcon: String {
        switch replyScope { case "following": return "person.2"; case "mentioned": return "at"; default: return "globe" }
    }

    private func attachmentChip(_ label: String, _ icon: String, remove: @escaping () -> Void) -> some View {
        HStack(spacing: 6) {
            Image(systemName: icon)
            Text(label).lineLimit(1)
            Spacer()
            Button { remove() } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
        }
        .font(Theme.body(13)).foregroundStyle(Theme.snow).padding(10).cardSurface()
    }

    private var canPost: Bool {
        guard text.count <= maxChars else { return false }
        return !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !imageURLs.isEmpty
            || videoURL != nil || attachedTitle != nil || attachedArticle != nil || pollEnabled || quoting != nil
    }

    private func detectLink() {
        guard linkPreview == nil, let match = text.split(separator: " ").first(where: { $0.hasPrefix("http") }) else { return }
        Task { linkPreview = await PostComposerService.unfurl(String(match)) }
    }

    private func uploadImages(_ items: [PhotosPickerItem]) async {
        uploading = true; defer { uploading = false }
        var urls: [String] = []
        for item in items.prefix(4) {
            if let data = try? await item.loadTransferable(type: Data.self),
               let url = try? await MediaService.upload(data: data, prefix: "posts") {
                urls.append(url)
            }
        }
        imageURLs = urls
    }

    private func uploadVideo(_ item: PhotosPickerItem?) async {
        guard let item else { return }
        uploading = true; defer { uploading = false }
        guard let data = try? await item.loadTransferable(type: Data.self) else { return }
        videoURL = try? await MediaService.upload(data: data, prefix: "posts", ext: "mp4", contentType: "video/mp4")
    }

    /// @mention typeahead — search profiles for the @token at the caret.
    private func detectMention() async {
        guard let token = text.split(separator: " ").last.map(String.init),
              token.hasPrefix("@"), token.count >= 2 else { mentionHits = []; return }
        let q = String(token.dropFirst())
        let results = (try? await SearchService.search(q))?.people ?? []
        mentionHits = Array(results.prefix(5))
    }

    private func applyMention(_ p: Profile) {
        if let at = text.lastIndex(of: "@") {
            text.replaceSubrange(at..<text.endIndex, with: "@\(p.username) ")
        } else {
            text += "@\(p.username) "
        }
        mentionHits = []
    }

    private func submit() async {
        guard let uid = auth.userId, canPost else { return }
        submitting = true; defer { submitting = false }
        var np = PostComposerService.NewPost()
        np.body = text
        np.imageURLs = imageURLs
        np.videoURL = videoURL
        np.titleId = attachedTitle?.id
        np.articleId = attachedArticle?.id
        np.season = Int(season); np.episode = Int(episode)
        np.replyScope = replyScope
        np.publishAt = scheduleOn ? scheduleAt : nil
        np.repostOf = quoting?.id
        np.link = linkPreview
        np.pollOptions = pollEnabled ? pollOptions : []
        _ = try? await PostComposerService.create(authorId: uid, post: np)
        await onDone()
        dismiss()
    }
}

/// Sheet to attach an article (recent published).
struct ArticlePickerView: View {
    @Environment(\.dismiss) private var dismiss
    let onPick: (Article) -> Void
    @State private var articles: [Article] = []
    @State private var query = ""

    var body: some View {
        NavigationStack {
            List(articles) { article in
                Button { onPick(article); dismiss() } label: {
                    Text(article.title).foregroundStyle(Theme.snow)
                }.listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Attach article").navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query)
            .onChange(of: query) { _, q in Task { if q.count >= 2 { articles = (try? await ContentService.searchArticles(q)) ?? [] } } }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .task { articles = (try? await ContentService.latestArticles(limit: 20)) ?? [] }
        }
    }
}

/// Inline link-preview card used in the composer and post rows.
struct LinkPreviewCard: View {
    let preview: PostComposerService.LinkPreview
    var body: some View {
        HStack(spacing: 10) {
            if !preview.image.isEmpty {
                RemoteImage(urlString: preview.image).frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 8))
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(preview.title).font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow).lineLimit(2)
                if !preview.description.isEmpty {
                    Text(preview.description).font(Theme.body(11)).foregroundStyle(Theme.muted).lineLimit(2)
                }
            }
            Spacer()
        }
        .padding(10).cardSurface()
    }
}

/// A post thread: the post, its replies, and an inline reply composer.
struct PostThreadView: View {
    @Environment(AuthStore.self) private var auth
    let post: Post
    @State private var replies: [Post] = []
    @State private var likedIds: Set<UUID> = []
    @State private var replyText = ""
    @State private var sending = false

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                PostRow(post: post, isLiked: likedIds.contains(post.id),
                        onLike: { Task { await toggleLike(post) } })
                Divider().overlay(Theme.line)
                ForEach(replies) { reply in
                    NavigationLink(value: reply) {
                        PostRow(post: reply, isLiked: likedIds.contains(reply.id),
                                onLike: { Task { await toggleLike(reply) } })
                    }
                    .buttonStyle(.plain)
                    Divider().overlay(Theme.line)
                }
            }
        }
        .safeAreaInset(edge: .bottom) { replyBar }
        .appBackground()
        .navigationTitle("Post")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private var replyBar: some View {
        HStack(spacing: 8) {
            TextField("Post your reply…", text: $replyText, axis: .vertical)
                .font(Theme.body(14)).foregroundStyle(Theme.snow)
                .padding(10)
                .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 20))
            Button { Task { await sendReply() } } label: {
                Image(systemName: "paperplane.fill").foregroundStyle(.white)
                    .padding(10).background(Theme.brandGradient, in: Circle())
            }
            .disabled(sending || replyText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            .accessibilityLabel("Send reply")
        }
        .padding(12)
        .background(.ultraThinMaterial)
    }

    private func load() async {
        replies = (try? await FeedService.replies(to: post.id)) ?? []
        if let uid = auth.userId {
            let ids = [post.id] + replies.map(\.id)
            likedIds = (try? await FeedService.likedPostIds(userId: uid, in: ids)) ?? []
        }
    }

    private func toggleLike(_ p: Post) async {
        guard let uid = auth.userId else { return }
        if likedIds.contains(p.id) {
            likedIds.remove(p.id); try? await FeedService.unlike(postId: p.id, userId: uid)
        } else {
            likedIds.insert(p.id); try? await FeedService.like(postId: p.id, userId: uid)
        }
    }

    private func sendReply() async {
        guard let uid = auth.userId else { return }
        let body = replyText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        sending = true
        defer { sending = false }
        try? await FeedService.createPost(authorId: uid, body: body, parentId: post.id)
        await Notifier.notify(recipientId: post.authorId, actorId: uid, kind: .reply, postId: post.id)
        replyText = ""
        await load()
    }
}
