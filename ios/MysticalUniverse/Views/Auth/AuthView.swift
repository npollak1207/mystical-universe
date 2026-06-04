import SwiftUI

/// Sign-in / sign-up against Supabase Auth. New signups pass username +
/// display_name as user metadata, which the `handle_new_user` DB trigger
/// turns into a profile row (same as the web signup flow).
struct AuthView: View {
    @Environment(AuthStore.self) private var auth

    private enum Mode { case signIn, signUp }
    @State private var mode: Mode = .signIn
    @State private var email = ""
    @State private var password = ""
    @State private var username = ""
    @State private var displayName = ""
    @State private var isSubmitting = false
    @State private var errorMessage: String?

    var body: some View {
        ZStack {
            Theme.night.ignoresSafeArea()
            ScrollView {
                VStack(spacing: 24) {
                    header
                    picker
                    fields
                    if let errorMessage {
                        Text(errorMessage)
                            .font(Theme.body(13))
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    submitButton
                }
                .padding(24)
                .padding(.top, 40)
            }
        }
    }

    private var header: some View {
        VStack(spacing: 12) {
            Wordmark(size: 34)
            Text("Movies & TV, together.")
                .font(Theme.body(15))
                .foregroundStyle(Theme.muted)
        }
        .padding(.bottom, 8)
    }

    private var picker: some View {
        Picker("", selection: $mode) {
            Text("Log in").tag(Mode.signIn)
            Text("Sign up").tag(Mode.signUp)
        }
        .pickerStyle(.segmented)
    }

    @ViewBuilder private var fields: some View {
        VStack(spacing: 14) {
            if mode == .signUp {
                field("Username", text: $username, icon: "at")
                    .textInputAutocapitalization(.never)
                field("Display name", text: $displayName, icon: "person")
            }
            field("Email", text: $email, icon: "envelope")
                .textInputAutocapitalization(.never)
                .keyboardType(.emailAddress)
            secureField("Password", text: $password, icon: "lock")
        }
    }

    private func field(_ placeholder: String, text: Binding<String>, icon: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: icon).foregroundStyle(Theme.muted).frame(width: 18)
            TextField("", text: text, prompt: Text(placeholder).foregroundColor(Theme.muted))
                .foregroundStyle(Theme.snow)
                .autocorrectionDisabled()
        }
        .padding(14)
        .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, lineWidth: 1))
    }

    private func secureField(_ placeholder: String, text: Binding<String>, icon: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: icon).foregroundStyle(Theme.muted).frame(width: 18)
            SecureField("", text: text, prompt: Text(placeholder).foregroundColor(Theme.muted))
                .foregroundStyle(Theme.snow)
        }
        .padding(14)
        .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, lineWidth: 1))
    }

    private var submitButton: some View {
        Button(action: submit) {
            HStack {
                if isSubmitting { ProgressView().tint(.white) }
                Text(mode == .signIn ? "Log in" : "Create account")
                    .font(Theme.body(16, .bold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 15)
            .background(Theme.brandGradient, in: RoundedRectangle(cornerRadius: 12))
            .foregroundStyle(.white)
        }
        .disabled(isSubmitting || !isValid)
        .opacity(isValid ? 1 : 0.5)
    }

    private var isValid: Bool {
        guard email.contains("@"), password.count >= 6 else { return false }
        if mode == .signUp { return !username.trimmingCharacters(in: .whitespaces).isEmpty }
        return true
    }

    private func submit() {
        errorMessage = nil
        isSubmitting = true
        Task {
            do {
                if mode == .signIn {
                    try await auth.signIn(email: email, password: password)
                } else {
                    try await auth.signUp(
                        email: email, password: password,
                        username: username, displayName: displayName
                    )
                }
            } catch {
                errorMessage = error.localizedDescription
            }
            isSubmitting = false
        }
    }
}
