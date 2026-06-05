import SwiftUI
import PhotosUI
import Supabase

// MARK: - Titles management

struct TitlesManageView: View {
    @State private var titles: [Title] = []
    @State private var editing: Title?
    @State private var creating = false
    @State private var importingTmdb = false

    var body: some View {
        List {
            ForEach(titles) { title in
                Button { editing = title } label: {
                    HStack(spacing: 10) {
                        RemoteImage(urlString: title.posterURL).frame(width: 32, height: 48).clipShape(RoundedRectangle(cornerRadius: 5))
                        VStack(alignment: .leading) {
                            Text(title.name).foregroundStyle(Theme.snow)
                            Text(title.kind.label).font(Theme.body(11)).foregroundStyle(Theme.muted)
                        }
                    }
                }
                .listRowBackground(Theme.panel)
                .swipeActions { Button("Delete", role: .destructive) { Task { try? await EntityService.deleteTitle(id: title.id); await load() } } }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .navigationTitle("Titles").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button { creating = true } label: { Label("New manual title", systemImage: "plus") }
                    Button { importingTmdb = true } label: { Label("Import from TMDB", systemImage: "arrow.down.circle") }
                } label: { Image(systemName: "plus") }
            }
        }
        .sheet(isPresented: $creating) { TitleFormView(existing: nil) { await load() } }
        .sheet(isPresented: $importingTmdb) { TmdbBrowserView { await load() } }
        .sheet(item: $editing) { t in TitleFormView(existing: t) { await load() } }
        .task { await load() }
    }
    private func load() async { titles = (try? await ContentService.titles(limit: 100)) ?? [] }
}

struct TitleFormView: View {
    @Environment(\.dismiss) private var dismiss
    let existing: Title?
    let onDone: () async -> Void
    @State private var name = ""; @State private var kind: TitleKind = .movie
    @State private var synopsis = ""; @State private var posterURL = ""; @State private var whereToWatch = ""

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name).listRowBackground(Theme.panel)
                Picker("Kind", selection: $kind) { Text("Movie").tag(TitleKind.movie); Text("TV").tag(TitleKind.tv); Text("Other").tag(TitleKind.other) }.listRowBackground(Theme.panel)
                TextField("Poster URL", text: $posterURL).listRowBackground(Theme.panel)
                TextField("Synopsis", text: $synopsis, axis: .vertical).listRowBackground(Theme.panel)
                TextField("Where to watch", text: $whereToWatch).listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle(existing == nil ? "New title" : "Edit title").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(name.isEmpty) }
            }
            .onAppear {
                if let t = existing { name = t.name; kind = t.kind; synopsis = t.synopsis ?? ""; posterURL = t.posterURL ?? ""; whereToWatch = t.whereToWatch ?? "" }
            }
        }
    }
    private func save() async {
        let p = posterURL.isEmpty ? nil : posterURL, s = synopsis.isEmpty ? nil : synopsis, w = whereToWatch.isEmpty ? nil : whereToWatch
        if let t = existing { try? await EntityService.updateTitle(id: t.id, name: name, kind: kind, synopsis: s, posterURL: p, whereToWatch: w) }
        else { try? await EntityService.createTitle(name: name, kind: kind, synopsis: s, posterURL: p, releaseDate: nil, whereToWatch: w) }
        await onDone(); dismiss()
    }
}

// MARK: - Collections management

struct CollectionsManageView: View {
    @State private var collections: [Collection] = []
    @State private var editing: Collection?
    @State private var creating = false

    var body: some View {
        List {
            ForEach(collections) { c in
                Button { editing = c } label: { Text(c.name).foregroundStyle(Theme.snow) }
                    .listRowBackground(Theme.panel)
                    .swipeActions { Button("Delete", role: .destructive) { Task { try? await EntityService.deleteCollection(id: c.id); await load() } } }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .navigationTitle("Collections").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { creating = true } label: { Image(systemName: "plus") } } }
        .sheet(isPresented: $creating) { CollectionFormView(existing: nil) { await load() } }
        .sheet(item: $editing) { c in CollectionFormView(existing: c) { await load() } }
        .task { await load() }
    }
    private func load() async { collections = (try? await ContentService.collections()) ?? [] }
}

struct CollectionFormView: View {
    @Environment(\.dismiss) private var dismiss
    let existing: Collection?
    let onDone: () async -> Void

    @State private var name = ""; @State private var description = ""; @State private var cover = ""
    @State private var coverItem: PhotosPickerItem?
    @State private var uploadingCover = false
    // Display
    @State private var sortMode = "newest"
    @State private var maxItems = ""
    // Rules
    @State private var match = "all"
    @State private var conditions: [RuleCondition] = []
    @State private var cats: [NamedID] = []; @State private var tags: [NamedID] = []
    @State private var titles: [NamedID] = []; @State private var authors: [NamedID] = []
    @State private var previewText = ""
    @State private var aiBusy = false
    @State private var saving = false
    // Overrides
    @State private var members: [MemberLite] = []
    @State private var exclusions: [MemberLite] = []
    @State private var pinSlug = ""

    private var rulesValue: CollectionRules? {
        conditions.isEmpty ? nil : CollectionRules(match: match, conditions: conditions)
    }
    private var previewKey: String {
        guard let r = rulesValue, let d = try? JSONEncoder().encode(r), let s = String(data: d, encoding: .utf8) else { return "" }
        return s
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name", text: $name).listRowBackground(Theme.panel)
                    TextField("Description", text: $description, axis: .vertical).listRowBackground(Theme.panel)
                }
                coverSection
                Section("Display") {
                    Picker("Order articles by", selection: $sortMode) {
                        Text("Newest first").tag("newest")
                        Text("Oldest first").tag("oldest")
                        Text("Highest review score").tag("top_score")
                        Text("Most viewed").tag("most_viewed")
                        Text("Title A–Z").tag("title_az")
                    }.listRowBackground(Theme.panel)
                    TextField("Max articles (optional)", text: $maxItems)
                        .keyboardType(.numberPad).listRowBackground(Theme.panel)
                }
                rulesSection
                if existing != nil { overridesSection }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle(existing == nil ? "New collection" : "Edit collection").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { Task { await save() } }.disabled(name.isEmpty || saving)
                }
            }
            .onChange(of: coverItem) { _, item in Task { await uploadCover(item) } }
            .task { await load() }
            .task(id: previewKey) { await refreshPreview() }
        }
    }

    // MARK: Sections

    @ViewBuilder private var coverSection: some View {
        Section("Cover image") {
            if !cover.isEmpty {
                RemoteImage(urlString: cover)
                    .frame(height: 140).frame(maxWidth: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .listRowInsets(EdgeInsets()).listRowBackground(Theme.panel)
            }
            PhotosPicker(selection: $coverItem, matching: .images) {
                Label(uploadingCover ? "Uploading…" : (cover.isEmpty ? "Upload cover image" : "Replace cover image"),
                      systemImage: "photo")
            }
            .disabled(uploadingCover).listRowBackground(Theme.panel)
            if !cover.isEmpty {
                Button(role: .destructive) { cover = "" } label: { Label("Remove cover", systemImage: "trash") }
                    .listRowBackground(Theme.panel)
            }
        }
    }

    @ViewBuilder private var rulesSection: some View {
        Section {
            Picker("Match", selection: $match) {
                Text("all rules").tag("all"); Text("any rule").tag("any")
            }.pickerStyle(.segmented).listRowBackground(Theme.panel)

            ForEach($conditions) { $cond in
                ConditionEditor(condition: $cond, cats: cats, tags: tags, titles: titles, authors: authors) {
                    conditions.removeAll { $0.id == cond.id }
                }
            }

            Button { conditions.append(RuleCondition(field: "category", value: .ids([]))) } label: {
                Label("Add rule", systemImage: "plus")
            }.listRowBackground(Theme.panel)

            Button { Task { await suggestAI() } } label: {
                Label(aiBusy ? "Thinking…" : "Suggest with AI", systemImage: "sparkles")
            }.disabled(aiBusy).listRowBackground(Theme.panel)

            if !previewText.isEmpty {
                Text(previewText).font(Theme.body(12)).foregroundStyle(Theme.muted).listRowBackground(Theme.panel)
            }
        } header: { Text("Auto-sort rules") } footer: {
            Text("Articles are added automatically when they match these rules.")
        }
    }

    @ViewBuilder private var overridesSection: some View {
        Section("Members & overrides") {
            HStack {
                TextField("Pin an article by slug", text: $pinSlug).autocorrectionDisabled()
                Button("Pin") { Task { await pin() } }.disabled(pinSlug.isEmpty)
            }.listRowBackground(Theme.panel)

            if members.isEmpty {
                Text("Nothing yet — add a rule or pin an article.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel)
            }
            ForEach(members) { m in
                HStack {
                    Text(m.title).foregroundStyle(Theme.snow).lineLimit(1)
                    if m.pinned { Text("pinned").font(Theme.body(11)).foregroundStyle(Theme.accent) }
                    Spacer()
                    if m.pinned {
                        Button("Unpin") { Task { await clearOverride(m.id) } }.font(Theme.body(12))
                    }
                    Button("Exclude") { Task { await exclude(m) } }.font(Theme.body(12)).foregroundStyle(Theme.muted)
                }.listRowBackground(Theme.panel)
            }

            if !exclusions.isEmpty {
                ForEach(exclusions) { e in
                    HStack {
                        Text(e.title).foregroundStyle(Theme.muted).lineLimit(1)
                        Spacer()
                        Button("Remove exclusion") { Task { await clearOverride(e.id) } }.font(Theme.body(12))
                    }.listRowBackground(Theme.panel)
                }
            }
        }
    }

    // MARK: Actions

    private func uploadCover(_ item: PhotosPickerItem?) async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self) else { return }
        uploadingCover = true; defer { uploadingCover = false }
        if let url = try? await MediaService.upload(data: data, prefix: "collections") { cover = url }
    }

    private func save() async {
        saving = true; defer { saving = false }
        let d = description.isEmpty ? nil : description
        let cv = cover.isEmpty ? nil : cover
        let maxN = Int(maxItems.trimmingCharacters(in: .whitespaces))
        do {
            _ = try await WebAPI.saveCollection(id: existing?.id, name: name, description: d, coverImageURL: cv,
                                                sortMode: sortMode, maxItems: maxN, rules: rulesValue)
            await onDone(); dismiss()
        } catch { dismiss() }
    }

    private func load() async {
        if let c = existing {
            name = c.name; description = c.description ?? ""; cover = c.coverImageURL ?? ""
            sortMode = c.sortMode ?? "newest"
            if let m = c.maxItems { maxItems = String(m) }
            if let r = c.rules { match = r.match; conditions = r.conditions }
        }
        async let ca = (try? await ContentService.categories()) ?? []
        async let tg = (try? await ContentService.tags(limit: 200)) ?? []
        async let ti = (try? await ContentService.titles(limit: 200)) ?? []
        async let au = (try? await ContentService.staffAuthors()) ?? []
        let (c1, t1, ti1, a1) = await (ca, tg, ti, au)
        cats = c1.map { NamedID(id: $0.id.uuidString, name: $0.name) }
        tags = t1.map { NamedID(id: $0.id.uuidString, name: $0.name) }
        titles = ti1.map { NamedID(id: $0.id.uuidString, name: $0.name) }
        authors = a1
        if existing != nil { await loadMembers() }
    }

    private func refreshPreview() async {
        guard let r = rulesValue else { previewText = ""; return }
        try? await Task.sleep(nanoseconds: 500_000_000)
        if Task.isCancelled { return }
        if let p = try? await WebAPI.previewCollectionRules(r) {
            let names = p.sample.prefix(3).map(\.title).joined(separator: ", ")
            previewText = "Matches \(p.count) article\(p.count == 1 ? "" : "s")" + (names.isEmpty ? "" : ": \(names)")
        }
    }

    private func suggestAI() async {
        aiBusy = true; defer { aiBusy = false }
        if let r = try? await WebAPI.suggestCollectionRules(name: name, description: description,
                                                            categories: cats, tags: tags, titles: titles, authors: authors) {
            match = r.match; conditions = r.conditions
        }
    }

    private func loadMembers() async {
        guard let cid = existing?.id else { return }
        struct Row: Decodable { let article: Article? }
        let rows: [Row] = (try? await Supa.client.from("article_collections")
            .select("position, article:articles(\(ARTICLE_SELECT))")
            .eq("collection_id", value: cid.uuidString)
            .order("position", ascending: true)
            .execute().value) ?? []
        struct Ovr: Decodable { let article_id: UUID; let mode: String }
        let ovr: [Ovr] = (try? await Supa.client.from("collection_overrides")
            .select("article_id, mode").eq("collection_id", value: cid.uuidString)
            .execute().value) ?? []
        let pinned = Set(ovr.filter { $0.mode == "include" }.map { $0.article_id })
        members = rows.compactMap { $0.article }.map {
            MemberLite(id: $0.id, title: $0.title, slug: $0.slug, pinned: pinned.contains($0.id))
        }
        let exIds = ovr.filter { $0.mode == "exclude" }.map { $0.article_id.uuidString }
        if exIds.isEmpty {
            exclusions = []
        } else {
            let ex: [Article] = (try? await Supa.client.from("articles")
                .select(ARTICLE_SELECT).in("id", values: exIds).execute().value) ?? []
            exclusions = ex.map { MemberLite(id: $0.id, title: $0.title, slug: $0.slug, pinned: false) }
        }
    }

    private func exclude(_ m: MemberLite) async {
        guard let cid = existing?.id else { return }
        try? await WebAPI.setCollectionOverride(collectionId: cid, articleId: m.id, mode: "exclude")
        await loadMembers(); await onDone()
    }
    private func clearOverride(_ id: UUID) async {
        guard let cid = existing?.id else { return }
        try? await WebAPI.setCollectionOverride(collectionId: cid, articleId: id, mode: "clear")
        await loadMembers(); await onDone()
    }
    private func pin() async {
        guard let cid = existing?.id else { return }
        let slug = pinSlug.trimmingCharacters(in: .whitespaces)
        guard !slug.isEmpty else { return }
        try? await WebAPI.pinCollectionBySlug(collectionId: cid, slug: slug)
        pinSlug = ""; await loadMembers(); await onDone()
    }
}

// MARK: - Rule builder support

private struct MemberLite: Identifiable, Hashable { let id: UUID; let title: String; let slug: String; let pinned: Bool }

private struct RuleFieldMeta { let key: String; let label: String; let input: String; let op: Bool }

private let RULE_FIELDS: [RuleFieldMeta] = [
    .init(key: "category", label: "Category is one of", input: "categories", op: false),
    .init(key: "tag", label: "Tags", input: "tags", op: true),
    .init(key: "title", label: "Franchise / title is one of", input: "titles", op: false),
    .init(key: "kind", label: "Article type is", input: "kinds", op: false),
    .init(key: "author", label: "Author is one of", input: "authors", op: false),
    .init(key: "source", label: "Source is", input: "sources", op: false),
    .init(key: "featured", label: "Featured", input: "boolean", op: false),
    .init(key: "has_hero", label: "Has a cover image", input: "boolean", op: false),
    .init(key: "keyword", label: "Title/body contains", input: "text", op: true),
    .init(key: "min_score", label: "Review score ≥", input: "number", op: false),
    .init(key: "min_views", label: "View count ≥", input: "number", op: false),
    .init(key: "published_after", label: "Published on/after", input: "date", op: false),
    .init(key: "published_before", label: "Published on/before", input: "date", op: false),
    .init(key: "published_within_days", label: "Published in last N days", input: "number", op: false),
]

private func ruleMeta(_ key: String) -> RuleFieldMeta { RULE_FIELDS.first { $0.key == key } ?? RULE_FIELDS[0] }

private func ruleDefaultValue(_ key: String) -> RuleValue {
    switch ruleMeta(key).input {
    case "categories", "tags", "titles", "authors", "kinds", "sources": return .ids([])
    case "boolean": return .flag(true)
    case "number": return .number(key == "published_within_days" ? 30 : 0)
    default: return .text("")
    }
}

private let KIND_OPTIONS: [NamedID] = [
    .init(id: "standard", name: "Standard"), .init(id: "review", name: "Review"), .init(id: "list", name: "List"),
]
private let SOURCE_OPTIONS: [NamedID] = [.init(id: "manual", name: "Manual"), .init(id: "youtube", name: "YouTube")]

private let ruleDateFormatter: DateFormatter = {
    let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX"); return f
}()

private struct ConditionEditor: View {
    @Binding var condition: RuleCondition
    let cats: [NamedID]; let tags: [NamedID]; let titles: [NamedID]; let authors: [NamedID]
    let onDelete: () -> Void

    private var m: RuleFieldMeta { ruleMeta(condition.field) }
    private func options(_ input: String) -> [NamedID] {
        switch input {
        case "categories": return cats
        case "tags": return tags
        case "titles": return titles
        case "authors": return authors
        case "kinds": return KIND_OPTIONS
        case "sources": return SOURCE_OPTIONS
        default: return []
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Picker("Field", selection: Binding(
                    get: { condition.field },
                    set: { f in condition.field = f; condition.value = ruleDefaultValue(f); condition.op = nil }
                )) {
                    ForEach(RULE_FIELDS, id: \.key) { Text($0.label).tag($0.key) }
                }.pickerStyle(.menu)
                Spacer()
                Button(role: .destructive, action: onDelete) { Image(systemName: "xmark.circle.fill") }
                    .buttonStyle(.plain).foregroundStyle(Theme.muted)
            }
            valueEditor
            HStack(spacing: 12) {
                if m.op {
                    Picker("", selection: Binding(get: { condition.op ?? "any" }, set: { condition.op = $0 })) {
                        Text("any").tag("any"); Text("all").tag("all")
                    }.pickerStyle(.segmented).frame(width: 130)
                }
                Toggle("NOT", isOn: Binding(get: { condition.negate ?? false }, set: { condition.negate = $0 }))
                    .toggleStyle(.button).font(Theme.body(12))
                Spacer()
            }
        }
        .padding(.vertical, 4)
        .listRowBackground(Theme.panel)
    }

    @ViewBuilder private var valueEditor: some View {
        switch m.input {
        case "categories", "tags", "titles", "authors", "kinds", "sources":
            NavigationLink {
                MultiSelectList(title: m.label, options: options(m.input),
                                selected: Binding(get: { condition.value.ids }, set: { condition.value = .ids($0) }))
            } label: {
                let sel = condition.value.ids
                HStack { Text("Choose"); Spacer(); Text(sel.isEmpty ? "none" : "\(sel.count) selected").foregroundStyle(Theme.muted) }
            }
        case "boolean":
            Toggle("Yes", isOn: Binding(get: { condition.value.flag }, set: { condition.value = .flag($0) }))
        case "text":
            TextField("comma-separated terms", text: Binding(get: { condition.value.text }, set: { condition.value = .text($0) }))
                .autocorrectionDisabled()
        case "number":
            TextField("number", value: Binding(get: { condition.value.number }, set: { condition.value = .number($0) }), format: .number)
                .keyboardType(.decimalPad)
        case "date":
            DatePicker("Date", selection: Binding(
                get: { ruleDateFormatter.date(from: condition.value.text) ?? Date() },
                set: { condition.value = .text(ruleDateFormatter.string(from: $0)) }
            ), displayedComponents: .date)
        default:
            EmptyView()
        }
    }
}

private struct MultiSelectList: View {
    let title: String
    let options: [NamedID]
    @Binding var selected: [String]

    var body: some View {
        List {
            if options.isEmpty {
                Text("Nothing to choose from yet.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel)
            }
            ForEach(options) { o in
                Button {
                    if selected.contains(o.id) { selected.removeAll { $0 == o.id } } else { selected.append(o.id) }
                } label: {
                    HStack {
                        Text(o.name).foregroundStyle(Theme.snow)
                        Spacer()
                        if selected.contains(o.id) { Image(systemName: "checkmark").foregroundStyle(Theme.accent) }
                    }
                }.listRowBackground(Theme.panel)
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: - Media library

struct MediaLibraryView: View {
    @State private var items: [MediaService.MediaItem] = []
    @State private var pick: PhotosPickerItem?
    @State private var uploading = false
    private let columns = [GridItem(.adaptive(minimum: 100), spacing: 8)]

    var body: some View {
        ScrollView {
            if uploading { ProgressView().tint(Theme.accent).padding() }
            LazyVGrid(columns: columns, spacing: 8) {
                ForEach(items) { item in
                    RemoteImage(urlString: item.url).frame(height: 100).clipShape(RoundedRectangle(cornerRadius: 8))
                        .contextMenu {
                            Button("Delete", role: .destructive) { Task { try? await MediaService.delete(prefix: "media", name: item.name); await load() } }
                        }
                }
            }.padding(12)
        }
        .appBackground()
        .navigationTitle("Media").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { PhotosPicker(selection: $pick, matching: .images) { Image(systemName: "plus") } } }
        .onChange(of: pick) { _, item in Task { await upload(item) } }
        .task { await load() }
    }
    private func load() async { items = (try? await MediaService.list(prefix: "media")) ?? [] }
    private func upload(_ item: PhotosPickerItem?) async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self) else { return }
        uploading = true; defer { uploading = false }
        _ = try? await MediaService.upload(data: data, prefix: "media")
        await load()
    }
}
