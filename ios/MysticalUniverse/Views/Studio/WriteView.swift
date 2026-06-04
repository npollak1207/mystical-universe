import SwiftUI
import PhotosUI

/// Full-featured article editor — parity with the desktop editor: hero image,
/// headline/standfirst, kind + templates, category, linked title, tags, a
/// Markdown body with a formatting toolbar + live preview, review fields,
/// per-article theme (accent/fonts/hero/width/dropcap), SEO, scheduling,
/// featured (staff), AI assist, and revision history.
struct WriteView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss
    let existing: Article?
    let onDone: () async -> Void

    // Core
    @State private var title = ""
    @State private var dek = ""
    @State private var bodyText = ""
    @State private var kind: ArticleKind = .standard
    @State private var categoryId: UUID?
    @State private var categories: [Category] = []
    // Hero
    @State private var heroURL = ""
    @State private var heroItem: PhotosPickerItem?
    @State private var uploadingHero = false
    // Linked title + tags
    @State private var linkedTitle: Title?
    @State private var showTitlePicker = false
    @State private var tags: [String] = []
    @State private var tagInput = ""
    // Review
    @State private var reviewScore: Double = 7.0
    @State private var verdict = ""
    @State private var pros = ""
    @State private var cons = ""
    @State private var whereToWatch = ""
    // Theme
    @State private var theme = ArticleTheme()
    // SEO / publishing
    @State private var metaDescription = ""
    @State private var ogImageURL = ""
    @State private var ogItem: PhotosPickerItem?
    @State private var featured = false
    @State private var scheduleOn = false
    @State private var scheduleAt = Date().addingTimeInterval(3600)
    @State private var revisions: [ArticleRevision] = []
    // UI
    @State private var preview = false
    @State private var aiBusy = false
    @State private var saving = false
    @State private var inlineImageItem: PhotosPickerItem?
    @State private var showVideoPrompt = false
    @State private var videoURLInput = ""
    @State private var showInsertBlocks = false

    private var isStaff: Bool { auth.profile?.role == .author || auth.profile?.role == .admin }
    private var words: Int { bodyText.split(whereSeparator: { $0 == " " || $0 == "\n" }).count }

    var body: some View {
        NavigationStack {
            Form {
                heroSection
                Section { headline; standfirst }
                typeSection
                metaSection
                bodySection
                if kind == .review { reviewSection }
                themeSection
                seoSection
                if !revisions.isEmpty { revisionsSection }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle(existing == nil ? "Write" : "Edit").navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar }
            .sheet(isPresented: $showInsertBlocks) { InsertBlockSheet { bodyText += $0 } }
            .sheet(isPresented: $showTitlePicker) { TitlePickerView { linkedTitle = $0 } }
            .alert("Embed video", isPresented: $showVideoPrompt) {
                TextField("YouTube / Vimeo URL", text: $videoURLInput)
                Button("Insert") {
                    let u = videoURLInput.trimmingCharacters(in: .whitespaces)
                    if !u.isEmpty { bodyText += "\n\n\(u)\n\n" }
                    videoURLInput = ""
                }
                Button("Cancel", role: .cancel) { videoURLInput = "" }
            }
            .onChange(of: heroItem) { _, item in Task { await upload(item) { heroURL = $0 } } }
            .onChange(of: ogItem) { _, item in Task { await upload(item) { ogImageURL = $0 } } }
            .onChange(of: inlineImageItem) { _, item in Task { await upload(item) { bodyText += "\n\n![](\($0))\n" } } }
            .task { await load() }
        }
    }

    // MARK: Sections

    @ViewBuilder private var heroSection: some View {
        Section("Cover") {
            if !heroURL.isEmpty {
                RemoteImage(urlString: heroURL).frame(height: 150).frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 10)).listRowInsets(EdgeInsets())
            }
            PhotosPicker(selection: $heroItem, matching: .images) {
                Label(heroURL.isEmpty ? "Add cover image" : "Replace cover", systemImage: "photo").foregroundStyle(Theme.accent)
            }.listRowBackground(Theme.panel)
            if !heroURL.isEmpty {
                Button("Remove cover", role: .destructive) { heroURL = "" }.listRowBackground(Theme.panel)
            }
            if uploadingHero { ProgressView().tint(Theme.accent).listRowBackground(Theme.panel) }
        }
    }

    private var headline: some View {
        TextField("Headline", text: $title, axis: .vertical).font(Theme.display(18)).listRowBackground(Theme.panel)
    }
    private var standfirst: some View {
        TextField("Standfirst / subtitle", text: $dek, axis: .vertical).listRowBackground(Theme.panel)
    }

    private var typeSection: some View {
        Section("Type") {
            Picker("Kind", selection: $kind) {
                Text("Article").tag(ArticleKind.standard)
                Text("Review").tag(ArticleKind.review)
                Text("List").tag(ArticleKind.list)
            }
            .onChange(of: kind) { _, k in applyTemplateIfEmpty(k) }
            Picker("Category", selection: $categoryId) {
                Text("None").tag(UUID?.none)
                ForEach(categories) { Text($0.name).tag(UUID?.some($0.id)) }
            }
        }
        .listRowBackground(Theme.panel)
    }

    private var metaSection: some View {
        Section("Tagging") {
            Button {
                showTitlePicker = true
            } label: {
                HStack {
                    Text(linkedTitle?.name ?? "Link a movie/show")
                        .foregroundStyle(linkedTitle == nil ? Theme.muted : Theme.snow)
                    Spacer()
                    if linkedTitle != nil { Button("Clear") { linkedTitle = nil }.font(Theme.body(12)).foregroundStyle(Theme.muted) }
                    Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
                }
            }
            // Tags
            if !tags.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(tags, id: \.self) { tag in
                            HStack(spacing: 4) {
                                Text("#\(tag)").font(Theme.body(12, .medium)).foregroundStyle(Theme.accentBright)
                                Button { tags.removeAll { $0 == tag } } label: { Image(systemName: "xmark.circle.fill").font(.system(size: 11)) }
                                    .foregroundStyle(Theme.muted)
                            }
                            .padding(.horizontal, 8).padding(.vertical, 5).background(Theme.accentSoft, in: Capsule())
                        }
                    }
                }
            }
            HStack {
                TextField("Add a tag", text: $tagInput).onSubmit { addTag() }
                Button("Add") { addTag() }.foregroundStyle(Theme.accent).disabled(tagInput.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
        .listRowBackground(Theme.panel)
    }

    private var bodySection: some View {
        Section {
            // Insert-block palette (the web "/" menu) + quick formatting toolbar.
            Button { showInsertBlocks = true } label: {
                Label("Insert block", systemImage: "plus.app").font(Theme.body(14, .semibold)).foregroundStyle(Theme.accent)
            }
            .listRowBackground(Theme.panel)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 18) {
                    fmtIcon("textformat") { insertBlock("## ") }
                    fmtIcon("textformat.size.smaller") { insertBlock("### ") }
                    fmtIcon("bold") { wrap("**") }
                    fmtIcon("italic") { wrap("*") }
                    fmtIcon("list.bullet") { insertBlock("- ") }
                    fmtIcon("list.number") { insertBlock("1. ") }
                    fmtIcon("text.quote") { insertBlock("> ") }
                    fmtIcon("link") { bodyText += "[text](https://)" }
                    fmtIcon("chevron.left.forwardslash.chevron.right") { wrap("`") }
                    fmtIcon("curlybraces") { bodyText += "\n```\ncode\n```\n" }
                    fmtIcon("tablecells") { bodyText += "\n\n| Column | Column |\n| --- | --- |\n| Cell | Cell |\n\n" }
                    PhotosPicker(selection: $inlineImageItem, matching: .images) { Image(systemName: "photo") }
                    fmtIcon("play.rectangle") { showVideoPrompt = true }
                    fmtIcon("eye.slash") { wrap("||") }
                    fmtIcon("exclamationmark.bubble") { bodyText += "\n\n:::note\nSomething worth highlighting.\n:::\n\n" }
                    fmtIcon("textformat.superscript") { bodyText += "[^1]\n\n[^1]: Footnote." }
                    fmtIcon("minus") { bodyText += "\n\n---\n\n" }
                }
                .font(.system(size: 16)).foregroundStyle(Theme.accent).padding(.vertical, 2)
            }
            .listRowBackground(Theme.panel)

            if preview {
                MarkdownBody(text: bodyText, accent: theme.accentColor ?? Theme.accent,
                             bodyDesign: theme.bodyFontDesign, dropCap: theme.dropCapEnabled)
                    .listRowBackground(Theme.panel)
            } else {
                TextEditor(text: $bodyText).frame(minHeight: 240).listRowBackground(Theme.panel)
            }
            HStack {
                Text("\(words) words · \(max(1, words / 200)) min read").font(Theme.body(11)).foregroundStyle(Theme.muted)
                Spacer()
                Toggle("Preview", isOn: $preview).labelsHidden().tint(Theme.accent)
                Text("Preview").font(Theme.body(12)).foregroundStyle(Theme.muted)
            }
            .listRowBackground(Theme.panel)
        } header: { Text("Body") }
    }

    private var reviewSection: some View {
        Section("Review") {
            HStack { Text("Score: \(reviewScore, specifier: "%.1f")"); Slider(value: $reviewScore, in: 0...10, step: 0.5) }
            TextField("Verdict (one line)", text: $verdict, axis: .vertical)
            TextField("Pros (one per line)", text: $pros, axis: .vertical).lineLimit(2...6)
            TextField("Cons (one per line)", text: $cons, axis: .vertical).lineLimit(2...6)
            TextField("Where to watch", text: $whereToWatch)
        }
        .listRowBackground(Theme.panel)
    }

    private var themeSection: some View {
        Section("Theme") {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(ArticleTheme.presets, id: \.name) { preset in
                        Button(preset.name) { theme = preset.theme }
                            .font(Theme.body(12, .semibold)).foregroundStyle(Theme.snow)
                            .padding(.horizontal, 12).padding(.vertical, 6)
                            .background(Theme.panel2, in: Capsule()).overlay(Capsule().strokeBorder(Theme.line, lineWidth: 1))
                    }
                }
            }
            HStack(spacing: 10) {
                Text("Accent").font(Theme.body(13)).foregroundStyle(Theme.muted)
                ForEach(ArticleTheme.accentSwatches, id: \.self) { hex in
                    Circle().fill(Color(hexString: hex) ?? Theme.accent).frame(width: 26, height: 26)
                        .overlay(Circle().strokeBorder(.white, lineWidth: theme.accent == hex ? 2 : 0))
                        .onTapGesture { theme.accent = hex }
                }
            }
            ColorPicker("Custom accent", selection: Binding(
                get: { theme.accentColor ?? Theme.accent },
                set: { theme.accent = $0.toHexString() }
            ), supportsOpacity: false)
            if theme.accent != nil {
                Button("Reset accent") { theme.accent = nil }.font(Theme.body(12)).foregroundStyle(Theme.muted)
            }
            Picker("Hero", selection: Binding(get: { theme.hero ?? "standard" }, set: { theme.hero = $0 == "standard" ? nil : $0 })) {
                Text("Standard").tag("standard"); Text("Full").tag("full"); Text("Gradient").tag("gradient")
            }
            Picker("Width", selection: Binding(get: { theme.width ?? "standard" }, set: { theme.width = $0 == "standard" ? nil : $0 })) {
                Text("Standard").tag("standard"); Text("Wide").tag("wide")
            }
            Toggle("Drop cap", isOn: Binding(get: { theme.dropCapEnabled }, set: { theme.dropcap = $0 ? true : nil }))
            fontPicker("Heading font", get: { theme.headingFont ?? "" }, set: { theme.headingFont = $0.isEmpty ? nil : $0 })
            fontPicker("Body font", get: { theme.bodyFont ?? "" }, set: { theme.bodyFont = $0.isEmpty ? nil : $0 })
        }
        .listRowBackground(Theme.panel).tint(Theme.accent)
    }

    private func fontPicker(_ label: String, get: @escaping () -> String, set: @escaping (String) -> Void) -> some View {
        Picker(label, selection: Binding(get: get, set: set)) {
            ForEach(ArticleTheme.fontOptions, id: \.key) { Text($0.label).tag($0.key) }
        }
    }

    private var seoSection: some View {
        Section("SEO, scheduling & publishing") {
            TextField("Meta description", text: $metaDescription, axis: .vertical)
            PhotosPicker(selection: $ogItem, matching: .images) {
                Label(ogImageURL.isEmpty ? "Add social image" : "Replace social image", systemImage: "photo").foregroundStyle(Theme.accent)
            }
            if isStaff { Toggle("Featured on home", isOn: $featured) }
            Toggle("Schedule publish", isOn: $scheduleOn)
            if scheduleOn { DatePicker("Publish at", selection: $scheduleAt) }
            if aiBusy { ProgressView().tint(Theme.accent) }
            Button("AI: suggest headline") { Task { await ai("headline") } }.foregroundStyle(Theme.accent)
            Button("AI: suggest standfirst") { Task { await ai("dek") } }.foregroundStyle(Theme.accent)
            Button("AI: improve body") { Task { await ai("improve") } }.foregroundStyle(Theme.accent)
        }
        .listRowBackground(Theme.panel).tint(Theme.accent).disabled(aiBusy)
    }

    private var revisionsSection: some View {
        Section("Revisions") {
            ForEach(revisions) { rev in
                VStack(alignment: .leading, spacing: 2) {
                    Text(rev.title).font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow).lineLimit(1)
                    Text(rev.createdAt.formatted(date: .abbreviated, time: .shortened)).font(Theme.body(11)).foregroundStyle(Theme.muted)
                }
                .listRowBackground(Theme.panel)
                .swipeActions { Button("Restore") { title = rev.title; dek = rev.dek ?? ""; bodyText = rev.body }.tint(Theme.accent) }
            }
        }
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Button("Save draft") { Task { await save(publish: false) } }
                Button("Publish") { Task { await save(publish: true) } }
            } label: { Text("Save").bold() }
            .disabled(saving || title.trimmingCharacters(in: .whitespaces).isEmpty)
        }
    }

    // MARK: Helpers

    private func fmtIcon(_ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon) }
    }
    private func insertBlock(_ prefix: String) { bodyText += (bodyText.isEmpty || bodyText.hasSuffix("\n") ? "" : "\n") + prefix }
    private func wrap(_ marker: String) { bodyText += "\(marker)text\(marker)" }
    private func addTag() {
        let t = tagInput.trimmingCharacters(in: .whitespaces)
        guard !t.isEmpty, !tags.contains(t), tags.count < 20 else { tagInput = ""; return }
        tags.append(t); tagInput = ""
    }
    private func applyTemplateIfEmpty(_ k: ArticleKind) {
        guard bodyText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        if k == .review { bodyText = "## The setup\n\nWhat it's about, no spoilers.\n\n## What works\n\n\n\n## What doesn't\n\n\n\n## The verdict\n\nWho should watch it." }
        else if k == .list { bodyText = "## 1. First pick\n\n\n\n## 2. Second pick\n\n" }
    }

    private func upload(_ item: PhotosPickerItem?, _ assign: @escaping (String) -> Void) async {
        guard let item else { return }
        uploadingHero = true; defer { uploadingHero = false }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let url = try? await MediaService.upload(data: data, prefix: "media") else { return }
        assign(url)
    }

    private func ai(_ task: String) async {
        aiBusy = true; defer { aiBusy = false }
        guard let result = try? await WebAPI.aiAssist(task: task, title: title, body: bodyText, text: bodyText), !result.isEmpty else { return }
        switch task { case "headline": title = result; case "dek": dek = result; default: bodyText = result }
    }

    private func load() async {
        categories = (try? await ContentService.categories()) ?? []
        guard let a = existing else { return }
        title = a.title; dek = a.dek ?? ""; bodyText = a.body; kind = a.kind
        categoryId = a.categoryId; reviewScore = a.reviewScore ?? 7.0
        verdict = a.reviewVerdict ?? ""; pros = (a.pros ?? []).joined(separator: "\n"); cons = (a.cons ?? []).joined(separator: "\n")
        whereToWatch = a.whereToWatch ?? ""
        heroURL = a.heroImageURL ?? ""; metaDescription = a.metaDescription ?? ""; ogImageURL = a.ogImageURL ?? ""
        featured = a.featured; theme = a.theme ?? ArticleTheme()
        linkedTitle = a.linkedTitle
        tags = a.tags.map(\.name)
        revisions = (try? await AuthoringService.revisions(articleId: a.id)) ?? []
    }

    private func save(publish: Bool) async {
        guard let uid = auth.userId else { return }
        saving = true; defer { saving = false }
        let draft = AuthoringService.Draft(
            title: title, dek: dek, body: bodyText, kind: kind, categoryId: categoryId,
            reviewScore: reviewScore, publish: publish,
            metaDescription: metaDescription, ogImageURL: ogImageURL,
            scheduledAt: scheduleOn ? scheduleAt : nil,
            heroImageURL: heroURL, titleId: linkedTitle?.id, tags: tags, theme: theme, featured: featured,
            reviewVerdict: verdict,
            pros: pros.split(separator: "\n").map { String($0).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty },
            cons: cons.split(separator: "\n").map { String($0).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty },
            whereToWatch: whereToWatch
        )
        do {
            if let a = existing {
                try await AuthoringService.update(articleId: a.id, editorId: uid, draft: draft)
                if publish { try await AuthoringService.setPublished(articleId: a.id, published: true) }
            } else {
                _ = try await AuthoringService.create(authorId: uid, draft: draft)
            }
            await onDone(); dismiss()
        } catch { saving = false }
    }
}
