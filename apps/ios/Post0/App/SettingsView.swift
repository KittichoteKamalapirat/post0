import SwiftUI

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage(AppAppearance.storageKey) private var appearance = AppAppearance.system
    @State private var isSigningOut = false

    let configuration: SessionConfiguration
    let isAuthenticated: Bool
    let onSignOut: @MainActor () async -> Void

    private let version: String
    private let build: String

    init(
        configuration: SessionConfiguration,
        isAuthenticated: Bool,
        bundle: Bundle = .main,
        onSignOut: @escaping @MainActor () async -> Void
    ) {
        self.configuration = configuration
        self.isAuthenticated = isAuthenticated
        self.onSignOut = onSignOut
        version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "Unavailable"
        build = bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "Unavailable"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Make Post0 yours")
                            .font(.system(size: 28, weight: .bold, design: .rounded))
                        Text("A few simple choices for a more comfortable workspace.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 16)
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

                if isAuthenticated {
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

    @MainActor
    private func signOut() async {
        guard !isSigningOut else { return }
        isSigningOut = true
        await onSignOut()
        dismiss()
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
