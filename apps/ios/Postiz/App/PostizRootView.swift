import AuthenticationServices
import CryptoKit
import SwiftUI

enum Post0Design {
    static let ink = Color(red: 0.14, green: 0.17, blue: 0.18)
    static let accent = Color(red: 0.82, green: 0.20, blue: 0.24)
    static let canvas = Color(red: 0.985, green: 0.977, blue: 0.962)
    static let card = Color.white
    static let border = Color(red: 0.86, green: 0.85, blue: 0.82)
    static let actionFill = ink
    static let actionText = Color.white
}

struct Post0PrimaryButtonStyle: PrimitiveButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        Button(configuration)
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .tint(.black)
            .foregroundStyle(isEnabled ? Color.white : Color(uiColor: .secondaryLabel))
    }
}

struct SeagullMascot: View {
    @Environment(\.colorScheme) private var colorScheme
    enum Pose: Equatable { case flying, cheering, standing }
    let pose: Pose
    let size: CGFloat

    var body: some View {
        let tile: (column: CGFloat, row: CGFloat) = switch pose {
        case .flying: (1, 0)
        case .cheering: (1, 1)
        case .standing: (0, 2)
        }
        Image("SeagullPoses")
            .resizable()
            .interpolation(.high)
            .frame(width: size * 3, height: size * 3)
            .offset(x: (1 - tile.column) * size - (pose == .cheering ? size * 0.03 : 0), y: (1 - tile.row) * size)
            .frame(width: size * (pose == .cheering ? 0.90 : 0.84), height: size * 0.92)
            .clipped()
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .frame(width: size, height: size)
            .blendMode(colorScheme == .dark ? .normal : .multiply)
            .accessibilityHidden(true)
    }
}

private enum AuthenticatedRoute: Hashable {
    case composer
}

private enum FirstPostStage: Equatable {
    case welcome, connect, compose, schedule, review, result

    init?(fixture: FixtureScenario?) {
        switch fixture {
        case .onboardingWelcome: self = .welcome
        case .onboardingConnect, .onboardingConnectEmpty: self = .connect
        case .onboardingCompose: self = .compose
        case .onboardingSchedule: self = .schedule
        case .onboardingReview: self = .review
        case .onboardingResult, .onboardingResultSuccess, .onboardingResultFailed: self = .result
        default: return nil
        }
    }
}

private enum PreAuthStage {
    case welcome, offer, signIn
}

struct PostizRootView: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.colorScheme) private var colorScheme
    @ScaledMetric(relativeTo: .body) private var authButtonHeight = 50.0
    @ObservedObject var model: AppModel
    let fixtureMode: Bool
    let fixtureAuthenticated: Bool
    let fixtureSettings: Bool
    let fixtureScenario: FixtureScenario?
    @State private var completedOnboardingThisSession = false
    @State private var dismissedFixtureOnboarding = false
    @State private var replayOnboarding = false
    @State private var firstPostStage: FirstPostStage
    @State private var showsSettings: Bool
    @State private var authenticatedPath: [AuthenticatedRoute] = []
    @State private var preAuthStage: PreAuthStage
    @StateObject private var subscriptionStore = Post0SubscriptionStore.shared

    init(model: AppModel, fixtureMode: Bool, fixtureAuthenticated: Bool, fixtureSettings: Bool, fixtureScenario: FixtureScenario? = nil) {
        self.model = model
        self.fixtureMode = fixtureMode
        self.fixtureAuthenticated = fixtureAuthenticated
        self.fixtureSettings = fixtureSettings
        self.fixtureScenario = fixtureScenario
        _firstPostStage = State(initialValue: FirstPostStage(fixture: fixtureScenario) ?? .welcome)
        _showsSettings = State(initialValue: fixtureSettings)
        _authenticatedPath = State(initialValue: fixtureScenario?.isComposer == true ? [.composer] : [])
        let offerPreview = ProcessInfo.processInfo.arguments.contains("-post0OfferFlowPreview")
        _preAuthStage = State(initialValue: offerPreview ? .offer : (fixtureMode || fixtureAuthenticated ? .signIn : .welcome))
    }

    var body: some View {
        rootContent
        .task {
            if !fixtureMode && !fixtureAuthenticated {
                subscriptionStore.configure()
                await model.start()
            }
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active, !fixtureMode, !fixtureAuthenticated else { return }
            Task { await model.refreshPublicationStatuses() }
        }
        .onChange(of: model.authenticatedOwnerRevision) { _, _ in
            authenticatedPath.removeAll()
            firstPostStage = .welcome
            completedOnboardingThisSession = preAuthStage == .signIn
        }
        .onChange(of: model.onboardingOwnerScope) { _, scope in
            guard let userID = scope?.split(separator: "|").first else { return }
            if preAuthStage == .signIn, model.session.state == .authenticated,
               let key = onboardingCompletionKey {
                UserDefaults.standard.set(true, forKey: key)
            }
            if model.session.state == .guest,
               let key = onboardingCompletionKey,
               UserDefaults.standard.bool(forKey: key) {
                preAuthStage = .offer
            }
            Task { await subscriptionStore.identify(userID: String(userID)) }
        }
        .onOpenURL { url in
            Task { await model.handleOpenURL(url) }
        }
        .sheet(isPresented: providerSheetBinding) {
            providerSheet
        }
        .sheet(isPresented: $showsSettings) {
            settingsSheet
        }
        .alert("Post0", isPresented: errorBinding) {
            Button("OK", role: .cancel) { model.errorMessage = nil }
        } message: {
            Text(model.errorMessage ?? "Something went wrong.")
        }
    }

    @ViewBuilder
    private var rootContent: some View {
        Group {
            if fixtureAuthenticated {
                authenticated
            } else if fixtureMode && ProcessInfo.processInfo.arguments.contains("-post0OfferFlowPreview") {
                preAuthFlow
            } else if fixtureMode && ProcessInfo.processInfo.arguments.contains("-post0PaywallPreview") {
                Post0PaywallView(store: subscriptionStore, onFreePost: {}, onSubscribed: {}, preview: true,
                                 previewTrial: ProcessInfo.processInfo.arguments.contains("-post0TrialPreview"))
            } else if fixtureMode {
                signedOut(disabled: true)
            } else {
                switch model.session.state {
                case .restoring:
                    ProgressView("Restoring Post0")
                case .signedOut:
                    preAuthFlow
                case .guest:
                    if preAuthStage == .welcome {
                        firstPostFlow
                    } else {
                        preAuthFlow
                    }
                case .expired:
                    signedOut(disabled: false, message: "Your session expired. Sign in again to continue.")
                case .authenticated:
                    authenticated
                }
            }
        }
    }

    private var settingsSheet: some View {
        SettingsView(
            configuration: model.session.configuration,
            isAuthenticated: isAuthenticated,
            onSignOut: {
                completedOnboardingThisSession = false
                await model.signOut()
                await subscriptionStore.signOut()
                preAuthStage = .welcome
            },
            onResetOnboarding: resetOnboarding
        )
    }

    private var preAuthFlow: some View {
        Group {
            switch preAuthStage {
            case .welcome:
                FirstPostWelcomeView(
                    onContinue: {
                        Task {
                            await model.beginGuestOnboarding()
                            if model.session.state == .guest { firstPostStage = .connect }
                        }
                    }
                )
            case .offer:
                Post0PaywallView(
                    store: subscriptionStore,
                    onFreePost: { preAuthStage = .signIn },
                    onSubscribed: { preAuthStage = .signIn },
                    preview: false
                )
            case .signIn:
                signedOut(disabled: model.isLoading)
            }
        }
        .overlay(alignment: .topTrailing) {
            if preAuthStage == .welcome { settingsGear }
        }
    }

    private var settingsGear: some View {
        Button {
            showsSettings = true
        } label: {
            Image(systemName: "gearshape")
                .font(.system(size: 18, weight: .medium))
                .frame(width: 44, height: 44)
                .background(.white, in: Circle())
        }
        .accessibilityLabel("Settings")
        .accessibilityIdentifier("settingsButton")
        .padding(.trailing, 16)
        .padding(.top, 4)
    }

    private func signedOut(disabled: Bool, message: String? = nil) -> some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("POST0")
                        .font(.system(size: 14, weight: .heavy, design: .rounded))
                        .tracking(3)
                        .foregroundStyle(.primary)
                        .padding(.top, 24)

                    Text("Save your post.")
                        .font(.system(size: 37, weight: .bold, design: .rounded))
                        .tracking(-1.5)
                        .fixedSize(horizontal: false, vertical: true)
                        .foregroundStyle(.primary)
                        .accessibilityIdentifier(fixtureMode ? "fixtureSignedOutTitle" : "signedOutTitle")
                        .padding(.top, 96)
                        .padding(.bottom, message == nil ? 32 : 10)
                    if let message {
                        Text(message)
                            .font(.body)
                            .foregroundStyle(.secondary)
                            .padding(.bottom, 28)
                    }

                    VStack(spacing: 12) {
                    SignInWithAppleButton(.signIn) { request in
                        model.prepareAppleRequest(request)
                    } onCompletion: { result in
                        Task { await model.completeAppleSignIn(result) }
                    }
                    .signInWithAppleButtonStyle(.black)
                    .frame(height: authButtonHeight)
                    .clipShape(Capsule())
                    .accessibilityIdentifier("appleSignInButton")
                    .disabled(disabled)

                    GoogleSignInControl {
                        Task { await model.continueWithGoogle() }
                    }
                    .frame(minHeight: authButtonHeight)
                    .opacity(disabled ? 0.55 : 1)
                    .accessibilityIdentifier("googleSignInButton")
                    .disabled(disabled)

                    EmailSignInControl { model.beginSignIn() }
                        .frame(minHeight: authButtonHeight)
                        .accessibilityIdentifier("emailSignInButton")
                        .disabled(disabled)
                    }
                    .frame(maxWidth: .infinity)
                    if fixtureMode {
                        Text("Sign-in is disabled in the test fixture.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .padding(.top, 16)
                    }
                }
                .frame(maxWidth: 420)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 28)
                .padding(.bottom, 32)
            }
            .background(FirstPostStyle.paper.ignoresSafeArea())
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { settingsToolbarItem }
        }
    }

    private var authenticated: some View {
        Group {
            if !fixtureAuthenticated && model.onboardingOwnerScope == nil {
                ProgressView("Loading workspace")
            } else if shouldShowFirstPost {
                firstPostFlow
            } else {
                workspace
            }
        }
    }

    private var shouldShowFirstPost: Bool {
        if replayOnboarding { return true }
        if FirstPostStage(fixture: fixtureScenario) != nil { return !dismissedFixtureOnboarding }
        guard !fixtureMode, !completedOnboardingThisSession,
              let key = onboardingCompletionKey else { return false }
        return !UserDefaults.standard.bool(forKey: key)
    }

    private var onboardingCompletionKey: String? {
        guard let scope = model.onboardingOwnerScope else { return nil }
        let digest = SHA256.hash(data: Data(scope.utf8))
        return "post0.firstPostOnboardingCompleted." + digest.map { String(format: "%02x", $0) }.joined()
    }

    private var firstPostFlow: some View {
        NavigationStack {
            firstPostStageContent
                .animation(.easeInOut(duration: 0.25), value: firstPostStage)
        }
        .overlay(alignment: .topTrailing) {
            settingsGear
        }
    }


    @ViewBuilder
    private var firstPostStageContent: some View {
        switch firstPostStage {
        case .welcome:
            FirstPostWelcomeView(
                onContinue: { firstPostStage = .connect }
            )
        case .connect:
            FirstPostConnectView(
                accounts: model.accounts,
                        connectingProvider: model.connectingProvider,
                onConnect: model.beginProviderConnection,
                onContinue: { firstPostStage = .compose },
                onBack: { firstPostStage = .welcome }
            )
        case .compose:
            if let composer = model.composer {
                ComposerView(
                    model: composer,
                    onVideoSelected: { try await model.importVideo($0) },
                    onPublish: { draft, update in try await model.publish(draft, update: update) },
                    onStartNewPost: { await model.startNewPost() },
                    onAddChannel: { firstPostStage = .connect },
                    onReview: {
                        composer.scheduledFor = nil
                        firstPostStage = .review
                    },
                    onSchedule: onboardingScheduleAction
                )
            } else {
                ProgressView("Loading channels")
            }
        case .schedule:
            if let composer = model.composer {
                FirstPostScheduleView(
                    composer: composer,
                    onBack: { firstPostStage = .compose },
                    onContinue: { firstPostStage = .review }
                )
            }
        case .review:
            if let composer = model.composer {
                FirstPostReviewView(
                    composer: composer,
                    onPublish: { draft, update in try await model.publish(draft, update: update) },
                    onBack: { firstPostStage = .compose },
                    onSubmitted: { firstPostStage = .result }
                )
            }
        case .result:
            if let composer = model.composer {
                FirstPostResultView(
                    composer: composer,
                    onDone: finishFirstPost,
                    onRetry: {
                        composer.prepareRetry()
                        firstPostStage = .compose
                    }
                )
            }
        }
    }

    private var onboardingScheduleAction: (@MainActor () -> Void)? {
        guard model.session.state != .guest else { return nil }
        return { firstPostStage = .schedule }
    }

    private func finishFirstPost() {
        if let key = onboardingCompletionKey {
            UserDefaults.standard.set(true, forKey: key)
        }
        completedOnboardingThisSession = true
        replayOnboarding = false
        dismissedFixtureOnboarding = true
        authenticatedPath.removeAll()
        if model.session.state == .guest {
            preAuthStage = .offer
        } else {
            Task { await model.refreshHistory() }
        }
    }

    private func resetOnboarding() {
        if let key = onboardingCompletionKey {
            UserDefaults.standard.removeObject(forKey: key)
        }
        completedOnboardingThisSession = false
        replayOnboarding = true
        dismissedFixtureOnboarding = false
        firstPostStage = .welcome
        preAuthStage = .welcome
        authenticatedPath.removeAll()
    }

    private var workspace: some View {
        NavigationStack(path: $authenticatedPath) {
            PublicationHistoryView(
                state: model.history,
                canCompose: model.composer != nil,
                onCompose: { authenticatedPath.append(.composer) },
                onRefresh: { await model.refreshHistory() }
            )
            .navigationTitle("Post0")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { settingsToolbarItem }
            .navigationDestination(for: AuthenticatedRoute.self) { route in
                switch route {
                case .composer:
                    if let composer = model.composer {
                        ComposerView(
                            model: composer,
                            onVideoSelected: { try await model.importVideo($0) },
                            onPublish: { draft, update in try await model.publish(draft, update: update) },
                            onStartNewPost: { await model.startNewPost() },
                            onAddChannel: model.beginAccountConnection
                        )
                        .navigationTitle("New post")
                        .navigationBarTitleDisplayMode(.inline)
                        .onDisappear {
                            guard !fixtureMode && !fixtureAuthenticated else { return }
                            Task { await model.refreshHistory() }
                        }
                    } else {
                        ProgressView("Loading channels")
                    }
                }
            }
        }
    }

    private var settingsToolbarItem: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button {
                showsSettings = true
            } label: {
                Label("Settings", systemImage: "gearshape")
            }
            .accessibilityIdentifier("settingsButton")
        }
    }

    private var isAuthenticated: Bool {
        fixtureAuthenticated || model.session.state == .authenticated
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

private struct PublicationHistoryView: View {
    let state: PublicationHistoryState
    let canCompose: Bool
    let onCompose: () -> Void
    let onRefresh: () async -> Void

    var body: some View {
        List {
            contentHeader
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 14, leading: 22, bottom: 10, trailing: 22))

            if case .loading(previous: .none) = state {
                loadingRow
            } else if case .idle = state {
                loadingRow
            } else if case .failed(previous: .none) = state {
                initialFailure
            } else if let snapshot = state.snapshot {
                if case .loading = state {
                    statusNotice("Refreshing history", systemImage: "arrow.clockwise")
                }
                if case .failed = state {
                    retryNotice("Couldn’t refresh history")
                }
                if snapshot.omittedInvalidRowCount > 0 {
                    retryNotice("Some publications couldn’t be displayed")
                }
                if snapshot.rows.isEmpty {
                    emptyHistory
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 8, leading: 22, bottom: 8, trailing: 22))
                    .accessibilityIdentifier("publicationHistoryEmpty")
                } else {
                    ForEach(snapshot.rows) { row in
                        PublicationHistoryRow(row: row)
                            .listRowSeparator(.hidden)
                            .listRowBackground(Color.clear)
                            .listRowInsets(EdgeInsets(top: 7, leading: 22, bottom: 7, trailing: 22))
                    }
                }
                rangeFooter(snapshot)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Post0Design.canvas.ignoresSafeArea())
        .refreshable { await onRefresh() }
        .accessibilityIdentifier("publicationHistory")
    }

    private var contentHeader: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 7) {
                Text("YOUR WORKSPACE")
                    .font(.caption.weight(.bold))
                    .tracking(2)
                    .foregroundStyle(.secondary)
                Text("Your posts")
                    .font(.system(size: 34, weight: .bold, design: .rounded))
                    .tracking(-1)
                Text("Keep track of everything you share.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Button(action: onCompose) {
                HStack {
                    Label("Create a post", systemImage: "plus")
                    Spacer()
                    Image(systemName: "arrow.right")
                }
                .font(.body.weight(.semibold))
                .foregroundStyle(Post0Design.actionText)
                .padding(.horizontal, 20)
                .frame(minHeight: 56)
                .background(Post0Design.actionFill, in: RoundedRectangle(cornerRadius: 15))
            }
            .buttonStyle(.plain)
            .disabled(!canCompose)
            .accessibilityHint(canCompose ? "Opens the post composer" : "Channels are still loading")
            .accessibilityIdentifier("newPostButton")
        }
        .padding(.top, 14)
        .padding(.bottom, 9)
    }

    private var emptyHistory: some View {
        VStack(spacing: 12) {
            SeagullMascot(pose: .cheering, size: 180)
            Text("Your first post starts here")
                .font(.title3.weight(.bold))
            Text("Share a video and follow its journey across your channels.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Post0Design.border))
    }

    private var loadingRow: some View {
        VStack(spacing: 14) {
            ProgressView().controlSize(.large)
            Text("Gathering your posts")
                .font(.headline)
            Text("Your publication history will be here in a moment.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, minHeight: 210, alignment: .center)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Post0Design.border))
        .listRowSeparator(.hidden)
        .listRowBackground(Color.clear)
        .accessibilityIdentifier("publicationHistoryLoading")
    }

    private var initialFailure: some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.exclamationmark")
                .font(.system(size: 34))
                .foregroundStyle(Post0Design.accent)
            Text("Couldn’t load your posts")
                .font(.title3.weight(.bold))
            Text("Check your connection and try again.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Button("Try again") { Task { await onRefresh() } }
                .buttonStyle(.borderedProminent)
                .tint(Post0Design.actionFill)
                .accessibilityIdentifier("publicationHistoryRetry")
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Post0Design.border))
        .listRowSeparator(.hidden)
        .listRowBackground(Color.clear)
        .accessibilityIdentifier("publicationHistoryFailure")
    }

    private func statusNotice(_ text: String, systemImage: String) -> some View {
        Label(text, systemImage: systemImage)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .listRowSeparator(.hidden)
    }

    private func retryNotice(_ text: String) -> some View {
        HStack(spacing: 12) {
            Label(text, systemImage: "exclamationmark.circle")
                .font(.footnote)
                .foregroundStyle(.secondary)
            Spacer()
            Button("Retry") { Task { await onRefresh() } }
                .font(.footnote.weight(.medium))
        }
        .listRowSeparator(.hidden)
    }

    private func rangeFooter(_ snapshot: PublicationSnapshot) -> some View {
        Text("Organization publications · \(snapshot.window.start.formatted(date: .abbreviated, time: .omitted))–\(snapshot.window.end.formatted(date: .abbreviated, time: .omitted)). Drafts excluded. Updated \(snapshot.observedAt.formatted(date: .omitted, time: .shortened)).")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .padding(.vertical, 8)
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}

private struct PublicationHistoryRow: View {
    let row: PublicationRow

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            channelImage
            VStack(alignment: .leading, spacing: 7) {
                Text(verbatim: row.preview)
                    .font(.body.weight(.medium))
                    .lineLimit(2)
                Text(verbatim: "\(row.channel.name) · \(platformName)")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Label(statusLabel, systemImage: statusSymbol)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(statusColor)
                Text(dateLabel)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if let guidance {
                    Text(verbatim: guidance)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Post0Design.border))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(row.preview), \(row.channel.name), \(platformName), \(statusLabel), \(dateLabel)")
        .accessibilityIdentifier("publicationRow.\(row.id.rawValue)")
    }

    private var channelImage: some View {
        ZStack(alignment: .bottomTrailing) {
            AsyncImage(url: row.channel.picture) { phase in
                if case .success(let image) = phase {
                    image.resizable().scaledToFill()
                } else {
                    Image(systemName: "person.crop.square.fill")
                        .resizable()
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(width: 44, height: 44)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

            switch row.channel.platform {
            case .supported(let provider):
                Image(provider.historyBadgeAssetName)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 18, height: 18)
            case .other:
                Image(systemName: "circle.grid.2x2.fill")
                    .font(.system(size: 16))
                    .foregroundStyle(.primary, .background)
            }
        }
        .frame(width: 48, height: 48, alignment: .topLeading)
        .accessibilityHidden(true)
    }

    private var platformName: String {
        switch row.channel.platform {
        case .supported(let provider): provider.displayName
        case .other(let label): label
        }
    }

    private var statusLabel: String {
        switch row.status {
        case .pending: "Scheduled"
        case .processing: "Processing"
        case .published: "Published"
        case .failed: "Failed"
        case .unknown(.recurringProjection): "Recurring · occurrence status unavailable"
        case .unknown(.unrecognizedState): "Unknown"
        }
    }

    private var statusSymbol: String {
        switch row.status {
        case .pending: "calendar.badge.clock"
        case .processing: "clock.arrow.circlepath"
        case .published: "checkmark.circle.fill"
        case .failed: "exclamationmark.circle.fill"
        case .unknown: "questionmark.circle"
        }
    }

    private var statusColor: Color {
        switch row.status {
        case .pending: Color(red: 0.24, green: 0.39, blue: 0.67)
        case .processing: Color(red: 0.67, green: 0.39, blue: 0.12)
        case .published: Color(red: 0.13, green: 0.48, blue: 0.33)
        case .failed: Post0Design.accent
        case .unknown: .secondary
        }
    }

    private var dateLabel: String {
        let prefix: String
        switch row.status {
        case .pending: prefix = "Scheduled for"
        default: prefix = "Publish time"
        }
        return "\(prefix) \(row.publishTime.formatted(date: .abbreviated, time: .shortened))"
    }

    private var guidance: String? {
        switch row.status {
        case .processing:
            "Queued for publication; completion is not confirmed."
        case .failed:
            "Review this post in Post0 before trying again."
        case .unknown(.unrecognizedState):
            "Refresh or review this post in Post0 before trying again."
        case .unknown(.recurringProjection):
            "This occurrence is projected from a recurring post."
        default:
            nil
        }
    }
}

private extension Provider {
    var historyBadgeAssetName: String {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube: "PlatformYouTube"
        }
    }
}

private enum FirstPostStyle {
    static let paper = Color.white
    static let ink = Color.black
    static let muted = Color.black.opacity(0.64)
    static let blue = Color(red: 0.03, green: 0.41, blue: 0.93)
    static let line = Color.black.opacity(0.10)
}

private struct FirstPostPrimaryButton: View {
    let title: String
    let enabled: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 16, weight: .semibold))
                .frame(maxWidth: .infinity, minHeight: 52)
        }
        .buttonStyle(Post0PrimaryButtonStyle())
        .disabled(!enabled)
        .accessibilityIdentifier("firstPostPrimaryButton")
    }
}

private struct FirstPostWelcomeView: View {
    let onContinue: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Label("POST0", systemImage: "circle.grid.2x2.fill")
                        .font(.system(size: 16, weight: .heavy, design: .rounded))
                        .tracking(2)
                    Spacer()
                }
                .padding(.top, 22)
                Text("One video. Everywhere you post.")
                    .font(.system(size: 46, weight: .bold, design: .rounded))
                    .tracking(-2.2)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 44)
                    .accessibilityIdentifier("firstPostWelcomeTitle")
                FirstPostDiagram()
                    .frame(height: 284)
                    .padding(.top, 40)
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 25)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            FirstPostPrimaryButton(title: "Get started", enabled: true, action: onContinue)
                .padding(.horizontal, 25)
                .padding(.vertical, 12)
                .background(FirstPostStyle.paper)
        }
        .foregroundStyle(FirstPostStyle.ink)
        .background(FirstPostStyle.paper.ignoresSafeArea())
    }
}

private struct FirstPostDiagram: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulsing = false
    @State private var deliveryPhase: DeliveryPhase = .inbound
    @State private var deliveryProgress = 0.0

    private enum DeliveryPhase {
        case inbound, fanOut
    }

    var body: some View {
        GeometryReader { geometry in
            let width = geometry.size.width
            let height = geometry.size.height
            ZStack {
                RoundedRectangle(cornerRadius: 28)
                    .fill(Color(red: 0.91, green: 0.95, blue: 1))
                Path { path in
                    path.move(to: CGPoint(x: width * 0.24, y: height * 0.5))
                    path.addLine(to: CGPoint(x: width * 0.51, y: height * 0.5))
                    for y in [0.23, 0.5, 0.77] {
                        path.move(to: CGPoint(x: width * 0.51, y: height * 0.5))
                        path.addLine(to: CGPoint(x: width * 0.79, y: height * y))
                    }
                }
                .stroke(FirstPostStyle.blue.opacity(pulsing ? 0.65 : 0.27), style: StrokeStyle(lineWidth: 3, lineCap: .round))
                .animation(reduceMotion ? nil : .easeInOut(duration: 1.5).repeatForever(autoreverses: true), value: pulsing)
                movingThumbnails(width: width, height: height)
                Image(systemName: "person.crop.circle")
                    .font(.system(size: 58, weight: .regular))
                    .foregroundStyle(FirstPostStyle.blue)
                    .frame(width: 60, height: 60)
                    .position(x: width * 0.24, y: height * 0.5)
                Image("SeagullLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 77, height: 77)
                    .clipShape(RoundedRectangle(cornerRadius: 20))
                    .scaleEffect(pulsing && !reduceMotion ? 1.07 : 1)
                    .animation(reduceMotion ? nil : .easeInOut(duration: 1.5).repeatForever(autoreverses: true), value: pulsing)
                    .position(x: width * 0.51, y: height * 0.5)
                ForEach(Array(Provider.allCases.enumerated()), id: \.element) { index, provider in
                    Image("Source\(provider.displayName)")
                        .resizable()
                        .scaledToFit()
                        .padding(13)
                        .frame(width: 57, height: 57)
                        .background(.white, in: Circle())
                        .overlay(Circle().stroke(FirstPostStyle.line, lineWidth: 1))
                        .position(x: width * 0.79, y: height * [0.23, 0.5, 0.77][index])
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("A video travels from a person to Post0, then fans out to Instagram, TikTok, and YouTube")
        .task(id: reduceMotion) {
            pulsing = !reduceMotion
            deliveryPhase = .inbound
            deliveryProgress = 0
            guard !reduceMotion else { return }
            while !Task.isCancelled {
                withAnimation(.easeInOut(duration: 0.72)) { deliveryProgress = 1 }
                do { try await Task.sleep(nanoseconds: 850_000_000) } catch { break }
                deliveryPhase = .fanOut
                deliveryProgress = 0
                do { try await Task.sleep(nanoseconds: 150_000_000) } catch { break }
                withAnimation(.easeOut(duration: 0.82)) { deliveryProgress = 1 }
                do { try await Task.sleep(nanoseconds: 1_120_000_000) } catch { break }
                deliveryPhase = .inbound
                deliveryProgress = 0
                do { try await Task.sleep(nanoseconds: 280_000_000) } catch { break }
            }
        }
    }

    @ViewBuilder
    private func movingThumbnails(width: CGFloat, height: CGFloat) -> some View {
        if reduceMotion || deliveryPhase == .inbound {
            videoThumbnail
                .position(
                    x: width * (0.24 + 0.27 * (reduceMotion ? 0.5 : deliveryProgress)),
                    y: height * 0.5
                )
        } else {
            ForEach(0..<3, id: \.self) { index in
                videoThumbnail
                    .position(
                        x: width * (0.51 + 0.28 * deliveryProgress),
                        y: height * (0.5 + ([0.23, 0.5, 0.77][index] - 0.5) * deliveryProgress)
                    )
            }
        }
    }

    private var videoThumbnail: some View {
        ZStack {
            LinearGradient(
                colors: [Color(red: 0.39, green: 0.75, blue: 0.98), Color(red: 0.27, green: 0.62, blue: 0.60)],
                startPoint: .top, endPoint: .bottom
            )
            Circle()
                .fill(Color(red: 1, green: 0.88, blue: 0.55))
                .frame(width: 8, height: 8)
                .offset(x: 7, y: -9)
            Image(systemName: "mountain.2.fill")
                .font(.system(size: 15))
                .foregroundStyle(.white.opacity(0.86))
                .offset(y: 8)
            Image(systemName: "play.fill")
                .font(.system(size: 7, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: 15, height: 15)
                .background(.black.opacity(0.46), in: Circle())
        }
        .frame(width: 29, height: 38)
        .clipShape(RoundedRectangle(cornerRadius: 5))
        .overlay(RoundedRectangle(cornerRadius: 5).stroke(.white, lineWidth: 2))
        .shadow(color: FirstPostStyle.blue.opacity(0.18), radius: 6, y: 3)
    }
}

private struct FirstPostConnectView: View {
    let accounts: [ConnectedAccount]
    let connectingProvider: Provider?
    let onConnect: (Provider) -> Void
    let onContinue: () -> Void
    let onBack: () -> Void

    private var readyCount: Int { accounts.filter { $0.availability == .ready }.count }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Button(action: onBack) { Label("Back", systemImage: "arrow.left") }
                    Spacer()
                }
                .font(.subheadline.weight(.semibold))
                .padding(.top, 22)
                FirstPostProgress(step: 1)
                    .padding(.top, 19)
                Text("Connect your channels")
                    .font(.system(size: 37, weight: .bold, design: .rounded))
                    .tracking(-1.5)
                    .padding(.top, 13)
                    .accessibilityIdentifier("firstPostConnectScreen")
                Text("Choose at least one.")
                    .foregroundStyle(FirstPostStyle.muted)
                    .padding(.top, 12)
                    .padding(.bottom, 17)
                ForEach(Provider.allCases, id: \.self) { provider in
                    let matches = accounts.filter { $0.provider == provider }
                    Button { onConnect(provider) } label: {
                    HStack(spacing: 14) {
                        Image("Source\(provider.displayName)")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 40, height: 40)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(provider.displayName).font(.body.weight(.bold))
                            if matches.isEmpty {
                                Text("Not connected").foregroundStyle(FirstPostStyle.muted)
                            } else {
                                Text(matches.map { $0.displayName }.joined(separator: ", "))
                                    .lineLimit(1)
                                    .foregroundStyle(FirstPostStyle.muted)
                            }
                        }
                        .font(.caption)
                        Spacer(minLength: 4)
                        if connectingProvider == provider {
                            ProgressView()
                        } else {
                            Image(systemName: matches.contains(where: { $0.availability == .ready }) ? "checkmark.circle.fill" : "plus.circle")
                                .font(.title3)
                                .foregroundStyle(matches.contains(where: { $0.availability == .ready }) ? Color.green : FirstPostStyle.blue)
                        }
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(.white, in: RoundedRectangle(cornerRadius: 18))
                    .overlay(RoundedRectangle(cornerRadius: 18).stroke(FirstPostStyle.line, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .disabled(readyCount >= 3 || connectingProvider != nil)
                    .opacity(readyCount >= 3 ? 0.6 : 1)
                    .accessibilityIdentifier("connect\(provider.displayName)Button")
                    .padding(.bottom, 10)
                }
                if readyCount > 0 {
                    Text("\(readyCount) of 3 connected")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(FirstPostStyle.muted)
                        .padding(.top, 16)
                        .padding(.bottom, 50)
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 25)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            FirstPostPrimaryButton(title: "Continue", enabled: readyCount > 0, action: onContinue)
                .padding(.horizontal, 25)
                .padding(.vertical, 12)
                .background(FirstPostStyle.paper)
        }
        .foregroundStyle(FirstPostStyle.ink)
        .background(FirstPostStyle.paper.ignoresSafeArea())
    }
}

private struct FirstPostProgress: View {
    let step: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Text("\(step) of 3 · \(["Connect", "Create", "Review"][step - 1])")
                .font(.caption.weight(.semibold))
                .foregroundStyle(FirstPostStyle.muted)
            HStack(spacing: 7) {
                ForEach(1...3, id: \.self) { item in
                    Capsule()
                        .fill(item <= step ? FirstPostStyle.ink : FirstPostStyle.line)
                        .frame(height: 5)
                }
            }
        }
    }
}

private struct FirstPostScheduleView: View {
    @ObservedObject var composer: ComposerViewModel
    let onBack: () -> Void
    let onContinue: () -> Void
    @State private var scheduledAt = Date().addingTimeInterval(3_600)

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Button(action: onBack) { Label("Back to your post", systemImage: "arrow.left") }
                    .font(.subheadline.weight(.semibold))
                    .padding(.top, 18)
                Text("When should this go out?")
                    .font(.system(size: 36, weight: .bold, design: .rounded))
                    .tracking(-1.5)
                    .accessibilityIdentifier("firstPostScheduleScreen")
                Text("Scheduling requires Post0 Pro through publication.")
                    .font(.body)
                    .foregroundStyle(FirstPostStyle.muted)
                DatePicker("Publish at", selection: $scheduledAt,
                           in: Date().addingTimeInterval(120)...Date().addingTimeInterval(30 * 86_400))
                    .datePickerStyle(.graphical)
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 25)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            FirstPostPrimaryButton(title: "Review schedule", enabled: scheduledAt > Date().addingTimeInterval(60)) {
                composer.scheduledFor = scheduledAt
                onContinue()
            }
            .padding(.horizontal, 25)
            .padding(.vertical, 12)
            .background(FirstPostStyle.paper)
        }
        .foregroundStyle(FirstPostStyle.ink)
        .background(FirstPostStyle.paper.ignoresSafeArea())
    }
}

@MainActor
private struct FirstPostReviewView: View {
    @ObservedObject var composer: ComposerViewModel
    let onPublish: ComposerViewModel.PublishAction
    let onBack: () -> Void
    let onSubmitted: () -> Void

    private var selected: [ConnectedAccount] {
        composer.displayAccounts.filter { composer.form.isSelected($0) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 19) {
                Button(action: onBack) { Label("Edit post", systemImage: "arrow.left") }
                    .font(.subheadline.weight(.semibold))
                    .padding(.top, 22)
                FirstPostProgress(step: 3)
                    .padding(.top, 14)
            Text(composer.scheduledFor == nil ? "Ready to share?" : "Ready to schedule?")
                    .font(.system(size: 38, weight: .bold, design: .rounded))
                    .tracking(-1.5)
                    .accessibilityIdentifier("firstPostReviewScreen")
                VStack(alignment: .leading, spacing: 15) {
                    Label(composer.video?.fileURL.lastPathComponent ?? "No video selected", systemImage: "video.fill")
                        .font(.headline)
                    Divider()
                    Text(composer.form.text.isEmpty ? "No caption" : composer.form.text)
                        .font(.body)
                        .lineLimit(5)
                    if let scheduledFor = composer.scheduledFor {
                        Divider()
                        Label(scheduledFor.formatted(date: .abbreviated, time: .shortened), systemImage: "calendar.badge.clock")
                            .font(.subheadline.weight(.semibold))
                    }
                    Divider()
                    ForEach(selected) { account in
                        HStack(spacing: 10) {
                            Image("Source\(account.provider.displayName)")
                                .resizable()
                                .scaledToFit()
                                .frame(width: 25, height: 25)
                            Text("\(account.provider.displayName) · \(account.displayName)")
                                .font(.subheadline.weight(.medium))
                        }
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(.white, in: RoundedRectangle(cornerRadius: 20))
                if let validation = composer.validationMessage {
                    Label(validation, systemImage: "exclamationmark.circle")
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
                if let error = composer.errorMessage {
                    Label(error, systemImage: "exclamationmark.triangle")
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
                if composer.scheduledFor != nil {
                    Text("Your post will be held if Pro ends before it publishes.")
                        .font(.footnote)
                        .foregroundStyle(FirstPostStyle.muted)
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 25)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            FirstPostPrimaryButton(title: composer.isPublishing ? "Saving…" :
                (composer.scheduledFor == nil ? "Publish now" : "Schedule post"), enabled: composer.canPublish) {
                Task {
                    await composer.publish(using: onPublish)
                    if composer.hasSubmitted { onSubmitted() }
                }
            }
            .padding(.horizontal, 25)
            .padding(.vertical, 12)
            .background(FirstPostStyle.paper)
        }
        .foregroundStyle(FirstPostStyle.ink)
        .background(FirstPostStyle.paper.ignoresSafeArea())
    }
}

@MainActor
private struct FirstPostResultView: View {
    @ObservedObject var composer: ComposerViewModel
    let onDone: () -> Void
    let onRetry: () -> Void

    private var resultAccounts: [ConnectedAccount] {
        composer.displayAccounts.filter { composer.publishState?.destinations[$0.id] != nil }
    }

    private var hasAcceptedDestination: Bool {
        resultAccounts.contains { account in
            guard let state = composer.publishState?.destinations[account.id] else { return false }
            switch state {
            case .accepted, .processing, .published: return true
            default: return false
            }
        }
    }

    private var hasFailedDestination: Bool {
        resultAccounts.contains { account in
            guard let state = composer.publishState?.destinations[account.id] else { return false }
            if case .failed = state { return true }
            return false
        }
    }

    private var isClearSuccess: Bool {
        hasAcceptedDestination && !hasFailedDestination && !needsStatusCheck
    }

    private var resultHeading: String {
        if hasFailedDestination {
            return hasAcceptedDestination ? "Some channels need attention" : "Your post needs attention"
        }
        if needsStatusCheck { return "Check your post status" }
        return isClearSuccess ? "Your post is on its way" : "Your post needs attention"
    }

    private var needsStatusCheck: Bool {
        resultAccounts.contains { account in
            guard let state = composer.publishState?.destinations[account.id] else { return false }
            switch state {
            case .outcomeUnknown, .pending, .submitting: return true
            default: return false
            }
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 21) {
                Image(systemName: isClearSuccess ? "checkmark.circle.fill" : "exclamationmark.circle.fill")
                    .font(.system(size: 60))
                    .foregroundStyle(isClearSuccess ? FirstPostStyle.blue : Color.orange)
                    .padding(.top, 50)
                Text(resultHeading)
                    .font(.system(size: 38, weight: .bold, design: .rounded))
                    .tracking(-1.5)
                    .accessibilityIdentifier("firstPostResultScreen")
                if !isClearSuccess {
                    Text("Check each channel before retrying.")
                        .foregroundStyle(FirstPostStyle.muted)
                }
                VStack(spacing: 0) {
                    ForEach(resultAccounts) { account in
                        HStack(spacing: 12) {
                            Image("Source\(account.provider.displayName)")
                                .resizable()
                                .scaledToFit()
                                .frame(width: 31, height: 31)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(account.provider.displayName).font(.body.weight(.semibold))
                                Text(status(for: account)).font(.caption).foregroundStyle(FirstPostStyle.muted)
                            }
                            Spacer()
                        }
                        .padding(16)
                        if account.id != resultAccounts.last?.id { Divider().padding(.leading, 58) }
                    }
                }
                .background(.white, in: RoundedRectangle(cornerRadius: 20))
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 25)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) {
            FirstPostPrimaryButton(
                title: hasAcceptedDestination ? "Continue" : "Edit and retry",
                enabled: true,
                action: hasAcceptedDestination ? onDone : onRetry
            )
                .padding(.horizontal, 25)
                .padding(.vertical, 12)
                .background(FirstPostStyle.paper)
        }
        .foregroundStyle(FirstPostStyle.ink)
        .background(FirstPostStyle.paper.ignoresSafeArea())
    }

    private func status(for account: ConnectedAccount) -> String {
        guard let state = composer.publishState?.destinations[account.id] else { return "Status unavailable" }
        switch state {
        case .pending: return "Waiting"
        case .submitting: return "Sending to platform"
        case .accepted: return "Accepted by Post0"
        case .processing: return "Processing on platform"
        case .published: return "Published"
        case .failed(_, let reason, _): return "Failed: \(reason)"
        case .outcomeUnknown: return "Status not confirmed"
        case .cancelled: return "Cancelled"
        }
    }
}
