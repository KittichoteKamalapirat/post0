import SwiftUI

/// Settings, shown two ways: as the Account tab once signed in (who you are,
/// then the same rows as the web's account sheet), and as a sheet from the
/// signed-out screen.
struct SettingsView: View {
    enum Presentation { case sheet, accountTab }

    @Environment(\.dismiss) private var dismiss
    @AppStorage(AppAppearance.storageKey) private var appearance = AppAppearance.system
    @State private var isSigningOut = false

    let configuration: SessionConfiguration
    let presentation: Presentation
    let user: SignedInUser?
    let onSignOut: @MainActor () async -> Void

    private let version: String
    private let build: String

    init(
        configuration: SessionConfiguration,
        presentation: Presentation,
        user: SignedInUser? = nil,
        bundle: Bundle = .main,
        onSignOut: @escaping @MainActor () async -> Void
    ) {
        self.configuration = configuration
        self.presentation = presentation
        self.user = user
        self.onSignOut = onSignOut
        version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "Unavailable"
        build = bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "Unavailable"
    }

    var body: some View {
        switch presentation {
        case .accountTab:
            NavigationStack {
                form
                    .contentMargins(.top, 4, for: .scrollContent)
                    .tabHeader("Account")
            }
        case .sheet:
            NavigationStack {
                form
                    .navigationTitle("Settings")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done") { dismiss() }
                                .disabled(isSigningOut)
                                .accessibilityIdentifier("settingsDoneButton")
                        }
                    }
            }
            .interactiveDismissDisabled(isSigningOut)
        }
    }

    private var form: some View {
        Form {
            Section {
                header
                    .padding(.vertical, presentation == .accountTab ? 4 : 16)
                    .listRowBackground(Color.clear)
            }

            Section("Your experience") {
                Picker("Appearance", selection: $appearance) {
                    ForEach(AppAppearance.allCases) { option in
                        Text(option.title).tag(option)
                    }
                }
                .pickerStyle(.menu)
                .accessibilityIdentifier("appearancePicker")
            }

            Section("Help and legal") {
                Link(destination: AppConfiguration.supportURL) {
                    Label("Contact support", systemImage: "envelope")
                }
                .accessibilityIdentifier("helpLink")

                Link(destination: frontendURL(path: "privacy")) {
                    Label("Privacy policy", systemImage: "hand.raised")
                }
                .accessibilityIdentifier("privacyPolicyLink")

                Link(destination: frontendURL(path: "terms")) {
                    Label("Terms of service", systemImage: "doc.text")
                }
                .accessibilityIdentifier("termsOfServiceLink")
            }

            Section("About") {
                LabeledContent("Version", value: version)
                LabeledContent("Build", value: build)
            }
            .accessibilityIdentifier("appVersionSection")

            if presentation == .accountTab {
                Section {
                    Button(role: .destructive) {
                        Task { await signOut() }
                    } label: {
                        if isSigningOut {
                            HStack {
                                ProgressView()
                                Text("Signing out…")
                            }
                        } else {
                            Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right")
                        }
                    }
                    .disabled(isSigningOut)
                    .accessibilityIdentifier("signOutButton")
                } footer: {
                    Text("You can sign in again at any time.")
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Post0Design.canvas.ignoresSafeArea())
        .tint(Color.primary)
        .accessibilityIdentifier("settingsView")
    }

    @ViewBuilder
    private var header: some View {
        if presentation == .accountTab {
            let name = user.map { $0.name.isEmpty ? $0.email : $0.name } ?? ""
            HStack(spacing: 14) {
                Text(verbatim: String(name.prefix(1)).uppercased())
                    .font(.system(size: 22, weight: .semibold, design: .rounded))
                    .frame(width: 56, height: 56)
                    .background(Post0Design.fill, in: Circle())
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(verbatim: name.isEmpty ? "Signed in" : name)
                        .font(.system(size: 22, weight: .bold, design: .rounded))
                        .lineLimit(1)
                    if let email = user?.email, !email.isEmpty, email != name {
                        Text(verbatim: email)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("accountIdentity")
        } else {
            VStack(alignment: .leading, spacing: 8) {
                Text("Make Post0 yours")
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                Text("A few simple choices for a more comfortable workspace.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
    }

    @MainActor
    private func signOut() async {
        guard !isSigningOut else { return }
        isSigningOut = true
        await onSignOut()
        isSigningOut = false
    }

    private func frontendURL(path: String) -> URL {
        var components = URLComponents()
        components.scheme = configuration.frontendBaseURL.scheme
        components.host = configuration.frontendBaseURL.host
        components.port = configuration.frontendBaseURL.port
        components.path = "/" + path
        return components.url!
    }
}
