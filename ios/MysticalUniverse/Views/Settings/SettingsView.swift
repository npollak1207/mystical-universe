import SwiftUI
import PhotosUI

/// Edit profile identity + avatar/banner.
struct SettingsView: View {
    @Environment(AuthStore.self) private var auth
    @State private var displayName = ""
    @State private var bio = ""
    @State private var links: [ProfileLink] = []
    @State private var avatarItem: PhotosPickerItem?
    @State private var bannerItem: PhotosPickerItem?
    @State private var avatarPreview: String?
    @State private var saving = false
    @State private var status: String?
    @State private var newsletterEmail = ""
    @State private var newsletterMsg: String?

    var body: some View {
        Form {
            Section("Photos") {
                PhotosPicker(selection: $avatarItem, matching: .images) {
                    HStack(spacing: 12) {
                        Avatar(urlString: avatarPreview ?? auth.profile?.avatarURL, name: displayName.isEmpty ? "?" : displayName, size: 56)
                        Text("Change avatar").foregroundStyle(Theme.accent)
                    }
                }
                .listRowBackground(Theme.panel)
                PhotosPicker(selection: $bannerItem, matching: .images) {
                    Label("Change banner", systemImage: "photo").foregroundStyle(Theme.accent)
                }
                .listRowBackground(Theme.panel)
            }
            Section("Identity") {
                TextField("Display name", text: $displayName).listRowBackground(Theme.panel)
                TextField("Bio", text: $bio, axis: .vertical).lineLimit(3...6).listRowBackground(Theme.panel)
            }
            Section("Links") {
                ForEach(links.indices, id: \.self) { i in
                    VStack(spacing: 6) {
                        TextField("Label", text: Binding(get: { links[i].label }, set: { links[i] = ProfileLink(label: $0, url: links[i].url) }))
                        TextField("URL", text: Binding(get: { links[i].url }, set: { links[i] = ProfileLink(label: links[i].label, url: $0) }))
                            .textInputAutocapitalization(.never)
                    }
                    .listRowBackground(Theme.panel)
                }
                .onDelete { links.remove(atOffsets: $0) }
                Button { links.append(ProfileLink(label: "", url: "")) } label: { Label("Add link", systemImage: "plus") }
                    .listRowBackground(Theme.panel)
            }
            Section("Newsletter") {
                TextField("Email", text: $newsletterEmail).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                    .listRowBackground(Theme.panel)
                Button("Subscribe") {
                    Task {
                        do { try await NewsletterService.subscribe(email: newsletterEmail); newsletterMsg = "Subscribed!" }
                        catch { newsletterMsg = "Couldn't subscribe." }
                    }
                }
                .disabled(!newsletterEmail.contains("@")).listRowBackground(Theme.panel)
                if let newsletterMsg { Text(newsletterMsg).font(Theme.body(12)).foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
            }
            if let status {
                Section { Text(status).font(Theme.body(13)).foregroundStyle(Theme.muted) }
            }
        }
        .scrollContentBackground(.hidden)
        .appBackground()
        .navigationTitle("Settings")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Save") { Task { await save() } }.disabled(saving)
            }
        }
        .onAppear {
            displayName = auth.profile?.displayName ?? ""
            bio = auth.profile?.bio ?? ""
            links = auth.profile?.links ?? []
        }
        .onChange(of: avatarItem) { _, item in Task { await upload(item, kind: .avatar) } }
        .onChange(of: bannerItem) { _, item in Task { await upload(item, kind: .banner) } }
    }

    private func save() async {
        guard let uid = auth.userId else { return }
        saving = true; defer { saving = false }
        do {
            try await SettingsService.updateProfile(userId: uid, displayName: displayName,
                                                    bio: bio.isEmpty ? nil : bio, links: links)
            await auth.loadProfile(userId: uid)
            status = "Saved."
        } catch { status = error.localizedDescription }
    }

    private func upload(_ item: PhotosPickerItem?, kind: SettingsService.ImageKind) async {
        guard let item, let uid = auth.userId else { return }
        guard let data = try? await item.loadTransferable(type: Data.self) else { return }
        do {
            let url = try await SettingsService.uploadImage(userId: uid, data: data, kind: kind)
            if kind == .avatar { avatarPreview = url }
            await auth.loadProfile(userId: uid)
            status = "\(kind == .avatar ? "Avatar" : "Banner") updated."
        } catch { status = error.localizedDescription }
    }
}
