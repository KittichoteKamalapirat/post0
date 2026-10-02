import AuthenticationServices
import GoogleSignInSwift
import SwiftUI

struct PostizRootView: View {
    @Environment(\.scenePhase) private var scenePhase
    @ObservedObject var model: AppModel
    let fixtureMode: Bool
    let fixtureAuthenticated: Bool

    var body: some View {
        Group {
            if fixtureAuthenticated {
                authenticated
            } else if fixtureMode {
                signedOut(disabled: true)
            } else {
                switch model.session.state {
                case .restoring:
                    ProgressView("Restoring Post0")
                case .signedOut:
                    signedOut(disabled: model.isLoading)
                case .expired:
                    signedOut(disabled: false, message: "Your session expired. Sign in again to continue.")
                case .authenticated:
                    authenticated
                }
            }
        }
        .task {
            if !fixtureMode && !fixtureAuthenticated { await model.start() }
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active, !fixtureMode, !fixtureAuthenticated else { return }
            Task { await model.refreshPublicationStatuses() }
        }
        .onOpenURL { url in
            Task { await model.handleOpenURL(url) }
        }
        .sheet(isPresented: providerSheetBinding) {
            providerSheet
        }
        .alert("Post0", isPresented: errorBinding) {
            Button("OK", role: .cancel) { model.errorMessage = nil }
        } message: {
            Text(model.errorMessage ?? "Something went wrong.")
        }
    }

    private func signedOut(disabled: Bool, message: String? = nil) -> some View {
        NavigationStack {
            VStack(spacing: 20) {
                Image(systemName: "play.rectangle.on.rectangle")
                    .font(.system(size: 56))
                    .accessibilityHidden(true)
                Text("Publish your video")
                    .font(.title.bold())
                    .accessibilityIdentifier(fixtureMode ? "fixtureSignedOutTitle" : "signedOutTitle")
                Text(message ?? "Sign in to Post0 to publish to Instagram, TikTok, and YouTube.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                VStack(spacing: 12) {
                    SignInWithAppleButton(.continue) { request in
                        model.prepareAppleRequest(request)
                    } onCompletion: { result in
                        Task { await model.completeAppleSignIn(result) }
                    }
                    .signInWithAppleButtonStyle(.black)
                    .frame(height: 50)
                    .accessibilityIdentifier("appleSignInButton")
                    .disabled(disabled)

                    GoogleSignInButton(scheme: .light, style: .wide, state: disabled ? .disabled : .normal) {
                        Task { await model.continueWithGoogle() }
                    }
                    .frame(height: 50)
                    .accessibilityIdentifier("googleSignInButton")
                    .disabled(disabled)

                    Button("Sign in with email") { model.beginSignIn() }
                        .buttonStyle(.bordered)
                        .accessibilityIdentifier("emailSignInButton")
                        .disabled(disabled)
                }
                .frame(maxWidth: 360)
                if fixtureMode {
                    Text("Sign-in is disabled in the test fixture.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(24)
            .navigationTitle("Post0")
        }
    }

    private var authenticated: some View {
        NavigationStack {
            Group {
                if let composer = model.composer {
                    VStack(spacing: 0) {
                        if !model.recoveredStatuses.isEmpty || model.hasPendingPublications {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Recent publication status")
                                    .font(.headline)
                                ForEach(model.recoveredStatuses, id: \.self) { status in
                                    Text(status)
                                        .font(.footnote)
                                }
                                if model.hasPendingPublications {
                                    Button("Refresh statuses") {
                                        Task { await model.refreshPublicationStatuses() }
                                    }
                                    .font(.footnote)
                                    .accessibilityIdentifier("refreshPublicationStatusesButton")
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding()
                            .background(.thinMaterial)
                            .accessibilityIdentifier("recoveredPublicationStatus")
                        }
                        ComposerView(
                            model: composer,
                            onVideoSelected: { try await model.importVideo($0) },
                            onPublish: { draft, update in try await model.publish(draft, update: update) },
                            onStartNewPost: { await model.startNewPost() }
                        )
                    }
                } else {
                    ProgressView("Loading accounts")
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Sign out") { Task { await model.signOut() } }
                        .accessibilityIdentifier("signOutButton")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        model.beginAccountConnection()
                    } label: {
                        Label("Connect account", systemImage: "person.badge.plus")
                    }
                    .accessibilityIdentifier("connectAccountButton")
                }
            }
        }
    }

    @ViewBuilder
    private var providerSheet: some View {
        NavigationStack {
            if let page = try? model.providerPage(), let flow = model.providerFlow {
                ProviderWebView(
                    page: page,
                    flow: flow,
                    router: ProviderWebRouter(configuration: model.session.configuration),
                    webViewConfiguration: model.session.makeWebViewConfiguration(),
                    controller: model.providerController,
                    onOpenExternal: { url in Task { await model.openExternalAuthorization(url) } },
                    onOutcome: { outcome in Task { await model.handleProviderOutcome(outcome) } }
                )
                .ignoresSafeArea(edges: .bottom)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { model.providerController.cancel() }
                    }
                    if flow == .signIn {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Continue") { Task { await model.finishWebSignIn() } }
                        }
                    }
                }
            } else {
                ContentUnavailableView("Unable to open Post0", systemImage: "exclamationmark.triangle")
            }
        }
    }

    private var providerSheetBinding: Binding<Bool> {
        Binding(
            get: { model.providerFlow != nil },
            set: { if !$0 { model.providerController.cancel(); model.providerFlow = nil } }
        )
    }

    private var errorBinding: Binding<Bool> {
        Binding(
            get: { model.errorMessage != nil },
            set: { if !$0 { model.errorMessage = nil } }
        )
    }
}
