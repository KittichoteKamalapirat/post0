import SwiftUI

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var isSigningOut = false
    @State private var replayOnDismiss = false

    let configuration: SessionConfiguration
    let isAuthenticated: Bool
    let onSignOut: @MainActor () async -> Void
    let onResetOnboarding: @MainActor () -> Void

    private let version: String
    private let build: String

    init(
        configuration: SessionConfiguration,
        isAuthenticated: Bool,
        bundle: Bundle = .main,
        onSignOut: @escaping @MainActor () async -> Void,
        onResetOnboarding: @escaping @MainActor () -> Void
    ) {
        self.configuration = configuration
        self.isAuthenticated = isAuthenticated
        self.onSignOut = onSignOut
        self.onResetOnboarding = onResetOnboarding
        version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "Unavailable"
        build = bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "Unavailable"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Your Post0 workspace")
                            .font(.system(size: 28, weight: .bold, design: .rounded))
                        Text("Replay onboarding or find help and account details.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 16)
                    .listRowBackground(Color.clear)
                }

                Section {
                    Button {
                        replayOnDismiss = true
                        dismiss()
                    } label: {
                        Label("Replay onboarding", systemImage: "arrow.counterclockwise")
                    }
                    .accessibilityIdentifier("resetOnboardingButton")
                } header: {
                    Text("Onboarding")
                } footer: {
                    Text("Start again at the welcome screen to test the first post flow.")
                }

                Section("Help and legal") {
                    Link(destination: AppConfiguration.supportURL) {
                        Label("Contact support", systemImage: "envelope")
                    }
                    .accessibilityIdentifier("helpLink")

                    Link(destination: configuration.privacyPolicyURL) {
                        Label("Privacy policy", systemImage: "hand.raised")
                    }
                    .accessibilityIdentifier("privacyPolicyLink")

                    Link(destination: configuration.termsOfServiceURL) {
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
        .onDisappear {
            guard replayOnDismiss else { return }
            replayOnDismiss = false
            onResetOnboarding()
        }
    }

    @MainActor
    private func signOut() async {
        guard !isSigningOut else { return }
        isSigningOut = true
        await onSignOut()
        dismiss()
    }
}
