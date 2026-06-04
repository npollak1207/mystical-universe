import Foundation
import Observation
import Supabase

/// Observable authentication + current-user state. Drives the auth gate in
/// `RootView`. Subscribes to Supabase auth changes so session restore,
/// sign-in and sign-out all flow through one place.
@MainActor
@Observable
final class AuthStore {
    enum Phase: Equatable {
        case loading      // restoring a persisted session at launch
        case signedOut
        case signedIn
    }

    private(set) var phase: Phase = .loading
    private(set) var session: Session?
    private(set) var profile: Profile?

    var userId: UUID? { session?.user.id }
    var isSignedIn: Bool { session != nil }

    private var watchTask: Task<Void, Never>?

    init() {
        start()
    }

    /// Listen for auth state changes for the lifetime of the app.
    func start() {
        watchTask?.cancel()
        watchTask = Task { [weak self] in
            guard let self else { return }
            // Emits an initial value on subscribe (current/persisted session,
            // or nil), which resolves the launch `.loading` state.
            for await (_, session) in await Supa.client.auth.authStateChanges {
                await self.apply(session: session)
            }
        }
    }

    private func apply(session: Session?) async {
        self.session = session
        if let session {
            phase = .signedIn
            await loadProfile(userId: session.user.id)
        } else {
            profile = nil
            phase = .signedOut
        }
    }

    func loadProfile(userId: UUID) async {
        do {
            let profile: Profile = try await Supa.client
                .from("profiles")
                .select()
                .eq("id", value: userId.uuidString)
                .single()
                .execute()
                .value
            self.profile = profile
        } catch {
            // Profile may not be readable yet right after signup; ignore.
            print("loadProfile failed:", error)
        }
    }

    // MARK: - Actions

    func signIn(email: String, password: String) async throws {
        try await Supa.client.auth.signIn(email: email, password: password)
    }

    func signUp(email: String, password: String, username: String, displayName: String) async throws {
        try await Supa.client.auth.signUp(
            email: email,
            password: password,
            data: [
                "username": .string(username),
                "display_name": .string(displayName.isEmpty ? username : displayName),
            ]
        )
    }

    func signOut() async {
        try? await Supa.client.auth.signOut()
    }
}
