import AuthenticationServices
import CryptoKit
import Post0Today
import StoreKit
import SwiftUI

// The top-center bird extends past both tile edges. Exclude the neighboring
// bird's tail below the left wing without trimming either wingtip.
private struct FlyingPoseMask: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.addLines([
            CGPoint(x: rect.minX, y: rect.minY),
            CGPoint(x: rect.maxX, y: rect.minY),
            CGPoint(x: rect.maxX, y: rect.maxY),
            CGPoint(x: rect.minX + rect.width * 0.10, y: rect.maxY),
            CGPoint(x: rect.minX + rect.width * 0.10, y: rect.midY),
            CGPoint(x: rect.minX, y: rect.minY + rect.height * 0.36)
        ])
        path.closeSubpath()
        return path
    }
}

struct Post0Logo: View {
    let size: CGFloat

    var body: some View {
        #if DEBUG
        let logo = Image("Post0LogoDev")
        #else
        let logo = Image("Post0Logo")
        #endif
        logo.resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

struct SeagullMascot: View {
    @Environment(\.colorScheme) private var colorScheme
    enum Pose: Equatable { case flying, cheering, standing }
    let pose: Pose
    let size: CGFloat

    var body: some View {
        Group {
            if pose == .flying {
                let tile = size / 1.10
                Image("SeagullPoses")
                    .resizable()
                    .interpolation(.high)
                    .frame(width: tile * 3, height: tile * 3)
                    .offset(x: -tile * 0.01, y: tile * 0.95)
                    .frame(width: size, height: tile * 0.85)
                    .clipShape(FlyingPoseMask())
            } else {
                Image("SeagullPoses")
                    .resizable()
                    .interpolation(.high)
                    .frame(width: size * 3, height: size * 3)
                    .offset(x: pose == .cheering ? -size * 0.03 : size,
                            y: pose == .cheering ? 0 : -size)
                    .frame(width: size * (pose == .cheering ? 0.90 : 0.84), height: size * 0.92)
                    .clipShape(RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
            }
        }
            .frame(width: size, height: size)
            .blendMode(colorScheme == .dark ? .normal : .multiply)
            .accessibilityHidden(true)
    }
}

private enum AuthenticatedRoute: Hashable {
    case composer, schedule, review, result
}

private enum FirstPostStage: Equatable {
    case welcome, heardFrom, connect, compose, schedule, review, result

    init?(fixture: FixtureScenario?) {
        switch fixture {
        case .onboardingWelcome: self = .welcome
        case .onboardingHeardFrom: self = .heardFrom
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
    case welcome, signIn
}

struct Post0RootView: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.calendar) private var deviceCalendar
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.dynamicTypeSize) private var typeSize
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
    @State private var managedPost: PublicationRow?
    @State private var requestedDay: Date?
    @State private var showsPro = false
    @State private var offerAfterSignIn = false
    @State private var savedDraftRevision = 0
    @State private var authenticatedPath: [AuthenticatedRoute] = []
    @State private var preAuthStage: PreAuthStage
    @State private var showsLaunchIntro: Bool
    @State private var launchIntroFinished = false
    @StateObject private var subscriptionStore = Post0SubscriptionStore.shared

    init(model: AppModel, fixtureMode: Bool, fixtureAuthenticated: Bool, fixtureSettings: Bool, fixtureScenario: FixtureScenario? = nil) {
        self.model = model
        self.fixtureMode = fixtureMode
        self.fixtureAuthenticated = fixtureAuthenticated
        self.fixtureSettings = fixtureSettings
        self.fixtureScenario = fixtureScenario
        _firstPostStage = State(initialValue: FirstPostStage(fixture: fixtureScenario) ?? .welcome)
        _showsSettings = State(initialValue: fixtureSettings)
        if let fixtureScenario, fixtureScenario.isComposer {
            _authenticatedPath = State(initialValue: fixtureScenario.isPostResult ? [.result] : [.composer])
        }
        let welcomePreview = ProcessInfo.processInfo.arguments.contains("-post0WelcomePreview")
        _preAuthStage = State(initialValue: fixtureMode && !welcomePreview ? .signIn : .welcome)
        _showsLaunchIntro = State(initialValue: !fixtureMode && !fixtureAuthenticated)
    }

    var body: some View {
        rootContent
        .overlay {
            if showsLaunchIntro {
                LaunchIntroView { launchIntroFinished = true }
                    .transition(.opacity)
            }
        }
        .onChange(of: launchIntroFinished && model.session.state != .restoring) { _, canHide in
            guard canHide else { return }
            withAnimation(.easeOut(duration: 0.25)) { showsLaunchIntro = false }
        }
        .task {
            if !fixtureMode && !fixtureAuthenticated {
                subscriptionStore.configure()
                await model.start()
            }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { model.appDidEnterBackground() }
            guard phase == .active, !fixtureMode, !fixtureAuthenticated else { return }
            Task { await model.refreshPublicationStatuses() }
            Task { await model.syncInspirationWithShareExtension() }
            Task { await subscriptionStore.refreshIfIdle(model.billingIdentity) }
        }
        .onChange(of: model.session.state) { _, state in
            if state == .expired { model.sessionDidExpire() }
        }
        .onChange(of: model.authenticatedOwnerRevision) { _, _ in
            authenticatedPath.removeAll()
            managedPost = nil
            showsPro = false
            if model.session.state != .guest { firstPostStage = .welcome }
            completedOnboardingThisSession = preAuthStage == .signIn
        }
        .onChange(of: model.onboardingOwnerScope) { _, _ in
            if model.session.state == .guest, let key = onboardingCompletionKey,
               UserDefaults.standard.bool(forKey: key) {
                requestUpgradeAfterSignIn()
            }
        }
        .task(id: model.billingIdentity) {
            guard let userID = model.billingIdentity, model.session.state == .authenticated else {
                subscriptionStore.clearIdentity()
                showsPro = false
                return
            }
            if preAuthStage == .signIn, let key = onboardingCompletionKey {
                replayOnboarding = false
                UserDefaults.standard.set(true, forKey: key)
                completedOnboardingThisSession = true
            }
            if model.guestWorkspaceToOffer != nil { offerAfterSignIn = false }
            await subscriptionStore.identify(userID, session: model.session)
            guard !Task.isCancelled, model.billingIdentity == userID, offerAfterSignIn else { return }
            if subscriptionStore.canBill(userID) {
                showsPro = true
            } else {
                offerAfterSignIn = false
            }
        }
        .task(id: analyticsScreen) {
            if let analyticsScreen { Post0Analytics.screen(analyticsScreen) }
        }
        .onOpenURL { url in
            Task { await model.handleOpenURL(url) }
        }
        .task(id: TodayLinkRequest(link: model.todayLink, readiness: historyReadiness)) { openTodayLink() }
        .sheet(isPresented: providerSheetBinding) {
            providerSheet
                .presentationBackground(Post0Design.canvas)
        }
        .sheet(isPresented: $model.showsEmailSignIn) {
            EmailSignInSheet(model: model, onGetStarted: model.session.state == .guest ? nil : {
                model.showsEmailSignIn = false
                offerAfterSignIn = false
                preAuthStage = .welcome
            })
            .presentationBackground(Post0Design.canvas)
        }
        .sheet(isPresented: $showsSettings) {
            settingsSheet
                .presentationBackground(Post0Design.canvas)
        }
        .sheet(item: $managedPost) { row in
            Group {
                if row.canManageSchedule {
                    ScheduledPostSheet(row: row, session: model.session, fixture: fixtureMode || fixtureAuthenticated) { replacement in
                        await model.scheduleChanged(row, replacement: replacement)
                    }
                } else {
                    PostDetails(row: row)
                }
            }
            .presentationBackground(Post0Design.canvas)
        }
        .sheet(isPresented: $showsPro, onDismiss: { offerAfterSignIn = false }) {
            if model.session.state == .authenticated || fixtureAuthenticated {
                Post0PaywallView(store: subscriptionStore, onFreePost: { showsPro = false },
                                 onSubscribed: { showsPro = false }, preview: fixtureAuthenticated,
                                 returningUser: !offerAfterSignIn, userID: model.billingIdentity)
                    .interactiveDismissDisabled(subscriptionStore.isPurchasing)
                    .presentationBackground(Post0Design.canvas)
            }
        }
        .alert("Your guest workspace is saved", isPresented: Binding(
            get: {
                model.guestWorkspaceToOffer != nil && !model.isLoading && model.composer != nil
                    && model.errorMessage == nil && model.providerFlow == nil
            },
            set: { if !$0 { model.guestWorkspaceToOffer = nil } }
        ), presenting: model.guestWorkspaceToOffer) { id in
            Button("Switch workspace") {
                guard let scope = model.onboardingOwnerScope else { return }
                Task {
                    do { try await switchWorkspace(to: id, from: scope) }
                    catch { model.errorMessage = "Couldn’t switch workspaces. Try again in Settings." }
                }
            }
            if model.canMergeGuest {
                Button("Review merge in Settings") { showsSettings = true }
            }
            Button("Stay here", role: .cancel) {}
        } message: { _ in
            Text(model.canMergeGuest
                 ? "Keep it separate or merge its channels, uploads and drafts into this workspace."
                 : "Your guest workspace is saved separately. You can also switch workspaces in Settings.")
        }
        .alert("Post0", isPresented: errorBinding) {
            Button("OK", role: .cancel) { model.errorMessage = nil }
        } message: {
            Text(model.errorMessage ?? "Something went wrong.")
        }
    }

    // The screen named in analytics: the sheet on top, else the flow underneath.
    // The posts workspace names its own tabs.
    private var analyticsScreen: String? {
        if showsPro { return "Paywall" }
        if showsSettings { return "Settings" }
        if model.showsEmailSignIn { return "Email sign-in" }
        switch model.session.state {
        case .restoring: return nil
        case .signedOut, .expired: return preAuthStage == .welcome ? "Welcome" : "Sign in"
        case .guest where preAuthStage == .signIn: return "Sign in"
        case .guest, .authenticated:
            if model.session.state == .authenticated && !shouldShowFirstPost {
                switch authenticatedPath.last {
                case .composer: return "Composer"
                case .schedule: return "Schedule"
                case .review: return "Review"
                case .result: return "Post result"
                case nil: return nil
                }
            }
            switch firstPostStage {
            case .welcome: return "Onboarding welcome"
            case .heardFrom: return "Onboarding heard from"
            case .connect: return "Onboarding connect"
            case .compose: return "Onboarding compose"
            case .schedule: return "Onboarding schedule"
            case .review: return "Onboarding review"
            case .result: return "Onboarding result"
            }
        }
    }

    @ViewBuilder
    private var rootContent: some View {
        Group {
            if fixtureAuthenticated {
                authenticated
            } else if fixtureMode && ProcessInfo.processInfo.arguments.contains("-post0WelcomePreview") {
                preAuthFlow
            } else if fixtureMode && ProcessInfo.processInfo.arguments.contains("-post0PaywallPreview") {
                Post0PaywallView(store: subscriptionStore, onFreePost: {}, onSubscribed: {}, preview: true,
                                 previewTrial: ProcessInfo.processInfo.arguments.contains("-post0TrialPreview"))
            } else if fixtureMode {
                signedOut(disabled: true)
            } else {
                switch model.session.state {
                case .restoring:
                    if !showsLaunchIntro { ProgressView("Restoring Post0") }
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
        let previewPro = fixtureAuthenticated && ProcessInfo.processInfo.arguments.contains("-post0FixturePro")
        return SettingsView(
            session: model.session,
            fixture: fixtureAuthenticated || fixtureMode,
            ownerScope: model.onboardingOwnerScope,
            accountState: fixtureAuthenticated
                ? (ProcessInfo.processInfo.arguments.contains("-post0GuestPreview") ? .guest : .authenticated)
                : model.session.state,
            onSignOut: {
                completedOnboardingThisSession = false
                offerAfterSignIn = false
                await model.signOut()
                await subscriptionStore.signOut()
                preAuthStage = .welcome
            },
            onResetOnboarding: resetOnboarding,
            onSwitchWorkspace: switchWorkspace,
            onWorkspaceChange: model.changeWorkspace,
            accounts: model.accounts,
            onPause: model.setChannelPaused,
            onRemove: model.removeChannel,
            onDeleted: model.eraseDeletedAccountDrafts,
            onConnect: model.beginProviderConnection,
            onShowPro: requestUpgrade,
            plan: fixtureAuthenticated ? (previewPro ? .apple : .free) : subscriptionStore.plan(for: model.billingIdentity),
            planDetails: previewPro ? PlanDetails(
                cycle: "Monthly", paid: "$14.99", expiration: Date(timeIntervalSince1970: 1797422400),
                willRenew: true, trial: false, complimentary: false
            ) : subscriptionStore.details,
            onRefreshBilling: {
                if !fixtureAuthenticated { await subscriptionStore.refreshIfIdle(model.billingIdentity) }
            }
        )
    }

    private var preAuthFlow: some View {
        Group {
            switch preAuthStage {
            case .welcome:
                FirstPostWelcomeView(
                    onContinue: {
                        Task {
                            guard !fixtureMode else { return }
                            await model.beginGuestOnboarding()
                            if model.session.state == .guest, firstPostStage == .welcome { firstPostStage = stageAfterWelcome }
                        }
                    },
                    onSignIn: { preAuthStage = .signIn },
                    isStarting: model.isLoading
                )
            case .signIn:
                signedOut(disabled: model.isLoading || fixtureMode, canGoBack: true)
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
                .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                .background(Post0Design.card, in: Circle())
        }
        .accessibilityLabel("Settings")
        .accessibilityIdentifier("settingsButton")
        .padding(.trailing, 16)
        .padding(.top, 4)
    }

    private func signedOut(disabled: Bool, message: String? = nil, canGoBack: Bool = false) -> some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 0) {
                    Post0Logo(size: 148)
                        .padding(.top, 16)

                    Text(firstPostStage == .welcome ? "Welcome back." : "Sign in to Post0.")
                        .font(.system(.largeTitle, design: .rounded, weight: .bold))
                        .tracking(-1)
                        .fixedSize(horizontal: false, vertical: true)
                        .foregroundStyle(Post0Design.ink)
                        .accessibilityIdentifier(fixtureMode ? "fixtureSignedOutTitle" : "signedOutTitle")
                        .padding(.top, 12)
                        .padding(.bottom, 10)
                    Text(message ?? "Sign in to find your drafts, channels and scheduled posts on any device.")
                        .foregroundStyle(Post0Design.muted)
                    // At accessibility sizes a pinned bar of three tall buttons would cover the copy, so they scroll with it.
                    if typeSize.isAccessibilitySize {
                        signInButtons(disabled: disabled).padding(.top, 28)
                    }
                }
                .multilineTextAlignment(.center)
                .frame(maxWidth: 420)
                .padding(.horizontal, Post0Design.pagePadding)
                .padding(.bottom, 32)
                .frame(maxWidth: .infinity)
            }
            .pinnedActions(when: !typeSize.isAccessibilitySize) {
                signInButtons(disabled: disabled)
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .post0NavigationBar()
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if canGoBack {
                    ToolbarItem(placement: .topBarLeading) {
                        Button("Back", systemImage: "chevron.backward") {
                            offerAfterSignIn = false
                            preAuthStage = .welcome
                        }
                        .disabled(model.isLoading)
                        .accessibilityIdentifier("signInBack")
                    }
                }
                settingsToolbarItem
            }
        }
    }

    private func signInButtons(disabled: Bool) -> some View {
        VStack(spacing: 12) {
            SignInWithAppleButton(.signIn) { request in
                model.prepareAppleRequest(request)
            } onCompletion: { result in
                Task { await model.completeAppleSignIn(result) }
            }
            .signInWithAppleButtonStyle(.black)
            .frame(height: min(authButtonHeight, 82))
            .clipShape(Capsule())
            .accessibilityIdentifier("appleSignInButton")
            .disabled(disabled)

            GoogleSignInControl {
                Task { await model.continueWithGoogle() }
            }
            .accessibilityIdentifier("googleSignInButton")
            .disabled(disabled)

            EmailSignInControl { model.beginSignIn() }
                .accessibilityIdentifier("emailSignInButton")
                .disabled(disabled)

            if fixtureMode {
                Text("Sign-in is disabled in the test fixture.")
                    .font(.footnote)
                    .foregroundStyle(Post0Design.muted)
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: 420)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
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

    private var onboardingCompletionKey: String? { storageKey("firstPostOnboardingCompleted", for: model.onboardingOwnerScope) }
    // Per person, so a second workspace does not ask again.
    private var heardFromKey: String? {
        storageKey("heardFromAsked", for: model.onboardingOwnerScope?.split(separator: "|").first.map(String.init))
    }

    private func storageKey(_ name: String, for scope: String?) -> String? {
        guard let scope else { return nil }
        let digest = SHA256.hash(data: Data(scope.utf8))
        return "post0.\(name)." + digest.map { String(format: "%02x", $0) }.joined()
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
                onContinue: { firstPostStage = stageAfterWelcome },
                onSignIn: model.session.state == .guest ? { preAuthStage = .signIn } : nil
            )
        case .heardFrom:
            FirstPostHeardFromView(onAnswer: finishHeardFrom)
        case .connect:
            if let composer = model.composer {
                FirstPostConnectView(
                    composer: composer,
                    connectingProvider: model.connectingProvider,
                    onConnect: model.beginProviderConnection,
                    onContinue: { firstPostStage = .compose },
                    onBack: { firstPostStage = .welcome }
                )
            }
        case .compose:
            if let composer = model.composer {
                ComposerView(
                    model: composer,
                    onVideoSelected: model.importVideo,
                    onPhotosSelected: model.importPhotos,
                    onDiscardMedia: model.discardMedia,
                    onStartNewPost: { await model.startNewPost() },
                    onAddChannel: { firstPostStage = .connect },
                    onReview: {
                        composer.scheduledFor = nil
                        firstPostStage = .review
                    },
                    onSchedule: onboardingScheduleAction,
                    isOnboarding: true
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
                    onPublish: submit,
                    onBack: { firstPostStage = .compose },
                    onSubmitted: { firstPostStage = .result }
                )
            }
        case .result:
            if let composer = model.composer {
                PostResultView(
                    isOnboarding: true,
                    composer: composer,
                    onDone: finishFirstPost,
                    onRetry: { ids in
                        composer.prepareRetry(only: ids)
                        firstPostStage = .compose
                    }
                )
            }
        }
    }

    // A new account is asked once. Replaying the introduction from Settings never asks.
    private var stageAfterWelcome: FirstPostStage {
        guard !replayOnboarding, let key = heardFromKey, !UserDefaults.standard.bool(forKey: key) else { return .connect }
        return .heardFrom
    }

    private func finishHeardFrom(_ source: HeardFromSource?) {
        guard firstPostStage == .heardFrom else { return }
        if let key = heardFromKey { UserDefaults.standard.set(true, forKey: key) }
        if let source { model.sendHeardFrom(source) }
        firstPostStage = .connect
    }

    private var onboardingScheduleAction: (@MainActor () -> Void)? {
        guard model.session.state != .guest,
              !(fixtureAuthenticated && ProcessInfo.processInfo.arguments.contains("-post0GuestPreview")) else { return nil }
        return { firstPostStage = .schedule }
    }

    private func requestUpgradeAfterSignIn() {
        offerAfterSignIn = true
        preAuthStage = .signIn
    }

    private func requestUpgrade() {
        if isAuthenticated {
            showsPro = true
        } else {
            showsSettings = false
            requestUpgradeAfterSignIn()
        }
    }

    private func switchWorkspace(to id: String, from scope: String) async throws {
        try await model.switchWorkspace(to: id, from: scope)
        replayOnboarding = false
        completedOnboardingThisSession = true
        if let key = onboardingCompletionKey { UserDefaults.standard.set(true, forKey: key) }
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
            requestUpgradeAfterSignIn()
        } else {
            Task {
                await model.startNewPost()
                await model.refreshHistory()
            }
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

    private func submit(_ draft: DraftPost, update: @escaping @MainActor (PublishState) -> Void) async throws {
        do {
            try await model.publish(draft, update: update)
        } catch PublishingError.subscriptionRequired {
            requestUpgrade()
            throw PublishingError.subscriptionRequired
        }
    }

    private var workspace: some View {
        NavigationStack(path: $authenticatedPath) {
            PostsWorkspaceView(
                model: model,
                state: model.history,
                onSettings: { showsSettings = true },
                drafts: model.drafts,
                canCompose: model.composer != nil && !model.isWorkingOnDraft,
                onCompose: {
                    Task {
                        await model.startNewPost()
                        if let group = model.channelFilter { model.composer?.toggleGroup(group) }
                        authenticatedPath = [.composer]
                    }
                },
                onRefresh: {
                    await model.refreshGroups()
                    await model.refreshHistory()
                    await model.refreshWorkspaceDrafts()
                },
                onRefreshDrafts: model.reloadDrafts,
                loadMonth: model.history(in:),
                requestedDay: $requestedDay,
                onManage: { managedPost = $0 },
                onOpenDraft: { draft in
                    Task {
                        if await model.openDraft(draft) { authenticatedPath = [.composer] }
                    }
                },
                onDeleteDraft: { draft in Task { await model.deleteDraft(id: draft.id) } },
                savedDraftRevision: savedDraftRevision,
                draftRefreshError: model.draftRefreshError
            )
            .id(model.authenticatedOwnerRevision)
            .task { await model.reloadDrafts() }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: AuthenticatedRoute.self) { route in
                if let composer = model.composer {
                    destination(route, composer: composer)
                        .toolbar(.visible, for: .navigationBar)
                        .navigationBarTitleDisplayMode(.inline)
                }
            }
        }
        .disabled(model.isWorkingOnDraft)
        .overlay { if model.isWorkingOnDraft { ProgressView().padding().background(.regularMaterial, in: Capsule()) } }
    }

    @ViewBuilder
    private func destination(_ route: AuthenticatedRoute, composer: ComposerViewModel) -> some View {
        switch route {
        case .composer:
            ComposerView(
                model: composer,
                onVideoSelected: model.importVideo,
                onPhotosSelected: model.importPhotos,
                onDiscardMedia: model.discardMedia,
                onStartNewPost: model.startNewPost,
                onAddChannel: model.beginAccountConnection,
                onReview: {
                    composer.scheduledFor = nil
                    authenticatedPath.append(.review)
                },
                onSchedule: { authenticatedPath.append(.schedule) },
                onSaveDraft: {
                    Task {
                        if await model.saveDraft() {
                            savedDraftRevision += 1
                            authenticatedPath.removeAll()
                        }
                    }
                },
                groups: model.groupSnapshot?.groups ?? [],
                onRetry: { id in
                    composer.prepareRetry(only: [id])
                }
            )
        case .schedule:
            FirstPostScheduleView(
                composer: composer,
                onBack: { authenticatedPath = [.composer] },
                onContinue: { authenticatedPath = [.composer, .review] },
                isOnboarding: false
            )
            .navigationBarBackButtonHidden(true)
            .post0NavigationBar()
        case .review:
            FirstPostReviewView(
                composer: composer,
                onPublish: submit,
                onBack: { authenticatedPath = [.composer] },
                onSubmitted: { authenticatedPath = [.result] },
                isOnboarding: false
            )
            .navigationBarBackButtonHidden(true)
            .post0NavigationBar()
        case .result:
            PostResultView(
                isOnboarding: false,
                composer: composer,
                onDone: {
                    authenticatedPath.removeAll()
                    Task { await model.startNewPost() }
                },
                onRetry: { ids in
                    composer.prepareRetry(only: ids)
                    authenticatedPath = [.composer]
                }
            )
            .navigationBarBackButtonHidden(true)
            .post0NavigationBar()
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

    private struct TodayLinkRequest: Equatable {
        let link: TodayLink?
        let readiness: Int
    }

    /// 0 nothing yet, 1 loading the first time, 2 there are posts to look in, 3 the first load failed.
    private var historyReadiness: Int {
        switch model.history {
        case .idle: 0
        case let .loading(previous): previous == nil ? 1 : 2
        case .loaded: 2
        case let .failed(previous): previous == nil ? 3 : 2
        }
    }

    /// A tap on a Home Screen widget lands on that post, or on that day of the calendar.
    private func openTodayLink() {
        guard let link = model.todayLink else { return }
        switch link {
        case .day:
            requestedDay = link.startOfDay(in: PostsMonth.displayCalendar(from: deviceCalendar))
            model.consumeTodayLink()
        case let .post(id):
            if let row = model.history.snapshot?.rows.first(where: { $0.id.rawValue == id }) {
                managedPost = row
                model.consumeTodayLink()
            } else if historyReadiness >= 2 {
                // The posts are here and this one is not: it was deleted or moved out of the window.
                model.consumeTodayLink()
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

private struct FirstPostPrimaryButton: View {
    let title: String
    let enabled: Bool
    let action: () -> Void

    var body: some View {
        Button(title, action: action)
            .buttonStyle(Post0PrimaryButtonStyle())
            .disabled(!enabled)
            .accessibilityIdentifier("firstPostPrimaryButton")
    }
}

extension View {
    func onboardingHeader(_ visible: Bool = true, @ViewBuilder content: () -> some View) -> some View {
        safeAreaInset(edge: .top, spacing: 0) {
            if visible {
                content()
                    .padding(.trailing, 46)
                    .padding(.horizontal, Post0Design.pagePadding)
                    .frame(maxWidth: 640, minHeight: 52)
                    .frame(maxWidth: .infinity)
                    .post0PinnedBar(.top)
            }
        }
    }

    func pinnedActions(when pinned: Bool = true, @ViewBuilder content: () -> some View) -> some View {
        safeAreaInset(edge: .bottom, spacing: 0) {
            if pinned {
                content()
                    .frame(maxWidth: 480)
                    .padding(.horizontal, Post0Design.pagePadding)
                    .padding(.vertical, 12)
                    .frame(maxWidth: .infinity)
                    .post0PinnedBar(.bottom)
            }
        }
    }
}

private struct FirstPostWelcomeView: View {
    let onContinue: () -> Void
    var onSignIn: (() -> Void)? = nil
    var isStarting = false
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ViewThatFits(in: .vertical) {
            story.frame(maxHeight: .infinity, alignment: .top)
            ScrollView { story }
        }
        .onboardingHeader {
            Text("Post0")
                .font(.system(.title2, design: .rounded, weight: .heavy))
                .tracking(-1)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .pinnedActions {
            VStack(spacing: 8) {
                FirstPostPrimaryButton(title: isStarting ? "Getting ready…" : "Get started",
                                       enabled: !isStarting, action: onContinue)
                if let onSignIn {
                    Button(action: onSignIn) {
                        let layout = typeSize.isAccessibilitySize
                            ? AnyLayout(VStackLayout(spacing: 4))
                            : AnyLayout(HStackLayout(spacing: 4))
                        layout {
                            Text("Already have an account?").foregroundStyle(Post0Design.muted)
                            Text("Sign in").fontWeight(.semibold).underline()
                        }
                        .font(.subheadline)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity, minHeight: Post0Design.touchTarget)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .disabled(isStarting)
                    .accessibilityLabel("Already have an account? Sign in")
                    .accessibilityIdentifier("welcomeSignInButton")
                    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
                }
            }
        }
        .foregroundStyle(Post0Design.ink)
        .background(Post0Design.canvas.ignoresSafeArea())
    }

    private var story: some View {
        VStack(alignment: .leading, spacing: 0) {
            WelcomeArtwork()
                .frame(minHeight: 160, idealHeight: 200, maxHeight: 305)
                .padding(.vertical, 16)
            Text("One post.\nAll your channels.")
                .font(.system(.largeTitle, design: .rounded, weight: .bold))
                .tracking(-1)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("firstPostWelcomeTitle")
            Text("Share photos and videos across eight platforms. Choose when each post goes live.")
                .font(.body)
                .lineSpacing(3)
                .foregroundStyle(Post0Design.muted)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 14)
                .padding(.bottom, Post0Design.scrollFade)
        }
        .frame(maxWidth: 480)
        .padding(.horizontal, Post0Design.pagePadding)
        .frame(maxWidth: .infinity)
    }
}

private struct FirstPostHeardFromView: View {
    /// `nil` when the person skips.
    let onAnswer: (HeardFromSource?) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("How did you hear about Post0?")
                    .font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .tracking(-1)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("firstPostHeardFromScreen")
                Text("One tap. It helps us know where to spend our time.")
                    .foregroundStyle(Post0Design.muted).padding(.vertical, 16)
                VStack(spacing: 0) {
                    ForEach(HeardFromSource.allCases, id: \.self) { source in
                        if source != HeardFromSource.allCases.first { Divider() }
                        Button { onAnswer(source) } label: {
                            Text(source.title)
                                .font(.headline)
                                .multilineTextAlignment(.leading)
                                .padding(.vertical, 12)
                                .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight, alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .accessibilityIdentifier("heardFrom.\(source.rawValue)")
                    }
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 16)
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 24)
            .frame(maxWidth: .infinity)
        }
        .onboardingHeader {
            Text("Post0")
                .font(.system(.title2, design: .rounded, weight: .heavy))
                .tracking(-1)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .pinnedActions {
            Button("Skip") { onAnswer(nil) }
                .buttonStyle(Post0SecondaryButtonStyle())
                .accessibilityIdentifier("skipHeardFrom")
        }
        .foregroundStyle(Post0Design.ink)
        .background(Post0Design.canvas.ignoresSafeArea())
    }
}

private struct FirstPostConnectView: View {
    @ObservedObject var composer: ComposerViewModel
    private var accounts: [ConnectedAccount] { composer.displayAccounts }
    let connectingProvider: Provider?
    let onConnect: (Provider) -> Void
    let onContinue: () -> Void
    let onBack: () -> Void

    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var choosingChannel = false
    @State private var pendingProvider: Provider?
    private var ready: Bool { accounts.contains { $0.availability == .ready } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if accounts.isEmpty {
                    VStack(spacing: 18) {
                        ZStack {
                            SeagullMascot(pose: .flying, size: 165)
                            ForEach(Array([Provider.instagram, .tiktok, .youtube].enumerated()), id: \.element) { index, provider in
                                ChannelIcon(asset: provider.badgeAssetName, size: 32)
                                    .padding(13).background(Post0Design.card, in: Circle())
                                    .shadow(color: .black.opacity(0.09), radius: 10, y: 4)
                                    .offset(x: CGFloat(index - 1) * 84, y: index == 1 ? 92 : 64)
                            }
                        }
                        .frame(height: 250)
                        .accessibilityHidden(true)
                        heading("Connect your channels")
                        Text("Start with one account. You can add more later.")
                            .foregroundStyle(Post0Design.muted)
                            .frame(maxWidth: 285)
                    }
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                } else {
                    heading("Your channels")
                    Text(ready ? "Choose where to share your post in the next step." : "Reconnect a channel or add another account to continue.")
                        .foregroundStyle(Post0Design.muted).padding(.vertical, 16)
                    VStack(spacing: 0) {
                        ChannelRows(model: composer) { account in
                            let layout = typeSize.isAccessibilitySize
                                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                                : AnyLayout(HStackLayout(spacing: 14))
                            layout {
                                providerIcon(account.provider)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(account.displayName).font(.headline)
                                    Text(account.provider.displayName).font(.subheadline).foregroundStyle(Post0Design.muted)
                                }
                                if !typeSize.isAccessibilitySize { Spacer(minLength: 4) }
                                if account.availability == .ready {
                                    Image(systemName: "checkmark.circle.fill")
                                        .foregroundStyle(Post0Design.connected).accessibilityLabel("Connected")
                                } else {
                                    Button("Reconnect") { onConnect(account.provider) }
                                        .font(.subheadline.bold()).frame(minHeight: Post0Design.touchTarget)
                                        .disabled(connectingProvider != nil)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.vertical, 14)
                        }
                    }
                    .padding(.horizontal, 16)
                    .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
                    if ready {
                        Button { choosingChannel = true } label: {
                            Label("Add another channel", systemImage: "plus")
                                .font(.subheadline.bold()).frame(minHeight: Post0Design.touchTarget)
                        }
                        .padding(.top, 10)
                        .disabled(connectingProvider != nil)
                        .accessibilityIdentifier("addAnotherChannel")
                    }
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 24)
            .frame(maxWidth: .infinity)
        }
        .onboardingHeader { FirstPostProgress(step: 1, onBack: onBack) }
        .pinnedActions {
            FirstPostPrimaryButton(
                title: connectingProvider.map { "Connecting to " + $0.displayName + "…" } ?? (ready ? "Continue" : "Add channel"),
                enabled: connectingProvider == nil
            ) {
                if ready { onContinue() } else { choosingChannel = true }
            }
        }
        .sheet(isPresented: $choosingChannel, onDismiss: {
            // Start the authorization session only after the sheet has closed.
            if let provider = pendingProvider {
                pendingProvider = nil
                onConnect(provider)
            }
        }) {
            ChannelPicker(connected: accounts.filter { $0.availability == .ready }.map(\.provider)) { provider in
                pendingProvider = provider
                choosingChannel = false
            }
        }
        .foregroundStyle(Post0Design.ink)
        .background(Post0Design.canvas.ignoresSafeArea())
    }

    private func heading(_ title: String) -> some View {
        Text(title)
            .font(.system(.largeTitle, design: .rounded, weight: .bold))
            .tracking(-1)
            .accessibilityIdentifier("firstPostConnectScreen")
    }
}

private func providerIcon(_ provider: Provider) -> some View {
    ChannelIcon(asset: provider.badgeAssetName, size: 36)
        .accessibilityHidden(true)
}

struct ChannelPicker: View {
    let connected: [Provider]
    let select: (Provider) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize

    private static let rowHeight: CGFloat = 60
    private static let fittedHeight = CGFloat(Provider.allCases.count) * rowHeight + 100

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Provider.allCases, id: \.self) { provider in
                        if provider != Provider.allCases.first { Divider().padding(.leading, 52) }
                        Button { select(provider) } label: {
                            HStack(spacing: 16) {
                                providerIcon(provider)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(provider == .facebook ? "Facebook Pages" : provider.displayName).font(.headline)
                                    if connected.contains(provider) {
                                        Text("Add another account").font(.subheadline).foregroundStyle(Post0Design.muted)
                                    }
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.medium))
                                    .foregroundStyle(Post0Design.muted)
                            }
                            .frame(minHeight: Self.rowHeight)
                            .contentShape(Rectangle())
                        }
                        .accessibilityIdentifier("connect\(provider.displayName)Button")
                    }
                }
                .buttonStyle(.plain)
                .padding(.horizontal, Post0Design.pagePadding)
            }
            .background(Post0Design.canvas)
            .navigationTitle("Add a channel")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .accessibilityIdentifier("closeChannelPicker")
                }
            }
        }
        .foregroundStyle(Post0Design.ink)
        .presentationDragIndicator(.visible)
        .presentationBackground(Post0Design.canvas)
        .presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.height(Self.fittedHeight), .large])
    }
}

struct FirstPostProgress: View {
    let step: Int
    var onBack: (() -> Void)? = nil

    var body: some View {
        HStack(spacing: 0) {
            Group {
                if let onBack {
                    Button(action: onBack) {
                        Image(systemName: "chevron.backward")
                            .font(.system(size: 18, weight: .semibold))
                            .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget, alignment: .leading)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel("Back")
                } else {
                    Color.clear
                }
            }
            .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
            VStack(alignment: .leading, spacing: 9) {
                Text("\(step) of 3 · \(["Connect", "Create", "Review"][step - 1])")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Post0Design.muted)
                HStack(spacing: 7) {
                    ForEach(1...3, id: \.self) { item in
                        Capsule()
                            .fill(item <= step ? Post0Design.ink : Post0Design.border)
                            .frame(height: 5)
                    }
                }
            }
        }
    }
}

private struct FirstPostScheduleView: View {
    @ObservedObject var composer: ComposerViewModel
    let onBack: () -> Void
    let onContinue: () -> Void
    var isOnboarding = true
    @State private var scheduledAt = Date().addingTimeInterval(3_600)

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Schedule your post")
                    .font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .tracking(-1)
                    .accessibilityIdentifier("firstPostScheduleScreen")
                Text("Choose a time in your local time zone.")
                    .font(.body)
                    .foregroundStyle(Post0Design.muted)
                DatePicker("Publish at", selection: $scheduledAt,
                           in: Date().addingTimeInterval(120)...Date().addingTimeInterval(30 * 86_400))
                    .onChange(of: scheduledAt) { _, date in composer.scheduleSelection = date }
                    .datePickerStyle(.graphical)
                    .tint(Post0Design.ink)
                    .padding(10)
                    .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous).strokeBorder(Post0Design.border))
                if let zone = TimeZone.current.localizedName(for: .generic, locale: .current) {
                    Text(zone).font(.footnote).foregroundStyle(Post0Design.muted)
                }
                if let validation = composer.validationMessage {
                    Label(validation, systemImage: "info.circle").font(.footnote)
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 24)
            .frame(maxWidth: .infinity)
        }
        .onboardingHeader(isOnboarding) { FirstPostProgress(step: 2, onBack: onBack) }
        .toolbar {
            if !isOnboarding {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Back", systemImage: "chevron.backward", action: onBack)
                }
            }
        }
        .pinnedActions {
            FirstPostPrimaryButton(title: "Review schedule", enabled: scheduledAt > Date().addingTimeInterval(60) && composer.canPublish) {
                composer.scheduledFor = scheduledAt
                onContinue()
            }
        }
        .foregroundStyle(Post0Design.ink)
        .background(Post0Design.canvas.ignoresSafeArea())
        .onAppear {
            if let previous = composer.scheduleSelection ?? composer.scheduledFor, previous > Date().addingTimeInterval(120) {
                scheduledAt = previous
            }
        }
    }
}

@MainActor
private struct FirstPostReviewView: View {
    @ObservedObject var composer: ComposerViewModel
    let onPublish: ComposerViewModel.PublishAction
    let onBack: () -> Void
    let onSubmitted: () -> Void
    var isOnboarding = true
    @Environment(\.dynamicTypeSize) private var typeSize

    private var selected: [ConnectedAccount] {
        composer.displayAccounts.filter { composer.form.isSelected($0) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 19) {
                Text(composer.scheduledFor == nil ? "Ready to share?" : "Ready to schedule?")
                    .font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .tracking(-1)
                    .accessibilityIdentifier("firstPostReviewScreen")
                let mediaLayout = typeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
                    : AnyLayout(HStackLayout(alignment: .top, spacing: 14))
                mediaLayout {
                    if let media = composer.video {
                        MediaPreview(media: media, coverMilliseconds: composer.form.coverMilliseconds)
                            .frame(width: 96)
                    }
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Caption").font(.footnote).foregroundStyle(Post0Design.muted)
                        Text(composer.form.text.isEmpty ? "No caption" : composer.form.text)
                            .font(.body)
                            .lineLimit(8)
                        if let media = composer.video, media.isPhoto {
                            Text(media.photoCount == 1 ? "1 photo" : "\(media.photoCount) photos")
                                .font(.footnote).foregroundStyle(Post0Design.muted)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(12)
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))

                ReviewSection(title: "When") {
                    ReviewRow(label: "Publish", value: composer.scheduledFor?.formatted(date: .abbreviated, time: .shortened) ?? "Now", divided: false)
                }

                VStack(alignment: .leading, spacing: 10) {
                    Text(selected.count == 1 ? "Posting to 1 channel" : "Posting to \(selected.count) channels")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Post0Design.muted)
                        .padding(.horizontal, 4)
                    ForEach(selected) { account in
                        ReviewCard {
                            channelHeader(account)
                            channelSettings(account)
                        }
                    }
                }

                if composer.isPublishing, case .uploading(let fraction) = composer.publishState?.upload {
                    ProgressView("Uploading media", value: fraction)
                }
                if let validation = composer.validationMessage {
                    Label(validation, systemImage: "exclamationmark.circle")
                        .font(.footnote)
                        .foregroundStyle(Post0Design.failure)
                }
                if let error = composer.errorMessage {
                    Label(error, systemImage: "exclamationmark.triangle")
                        .font(.footnote)
                        .foregroundStyle(Post0Design.failure)
                }
                if composer.scheduledFor != nil {
                    Text("Scheduled posts count toward the month they publish.")
                        .font(.footnote)
                        .foregroundStyle(Post0Design.muted)
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 24)
            .frame(maxWidth: .infinity)
        }
        .onboardingHeader(isOnboarding) {
            FirstPostProgress(step: 3, onBack: onBack)
                .disabled(composer.isPublishing)
        }
        .toolbar {
            if !isOnboarding {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Back", systemImage: "chevron.backward", action: onBack)
                        .disabled(composer.isPublishing)
                        .accessibilityIdentifier("Edit post")
                }
            }
        }
        .pinnedActions {
            VStack(spacing: 10) {
                if !composer.directIDs.isEmpty {
                    Group {
                        if composer.form.tiktokBrandedContent {
                            Text("By posting, you agree to TikTok’s [Branded Content Policy](https://www.tiktok.com/legal/page/global/bc-policy/en) and [Music Usage Confirmation](https://www.tiktok.com/legal/page/global/music-usage-confirmation/en).")
                        } else {
                            Text("By posting, you agree to TikTok’s [Music Usage Confirmation](https://www.tiktok.com/legal/page/global/music-usage-confirmation/en).")
                        }
                    }
                    .font(.footnote)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
                }
                FirstPostPrimaryButton(title: composer.isPublishing ? "Saving…" :
                    (composer.scheduledFor == nil ? "Publish now" : "Schedule post"), enabled: composer.canPublish) {
                    Task {
                        await composer.publish(using: onPublish)
                        if composer.hasSubmitted && !composer.isPublishing { onSubmitted() }
                    }
                }
            }
        }
        .foregroundStyle(Post0Design.ink)
        .background(Post0Design.canvas.ignoresSafeArea())
    }

    private func channelHeader(_ account: ConnectedAccount) -> some View {
        HStack(spacing: 12) {
            ChannelIcon(asset: account.provider.badgeAssetName, size: 32)
            VStack(alignment: .leading, spacing: 1) {
                Text(account.provider.displayName).font(.subheadline.weight(.semibold))
                Text(composer.creators[account.id]?.nickname ?? account.displayName)
                    .font(.footnote).foregroundStyle(Post0Design.muted)
                    .lineLimit(typeSize.isAccessibilitySize ? nil : 1)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func channelSettings(_ account: ConnectedAccount) -> some View {
        let form = composer.form
        switch account.provider {
        case .tiktok:
            if form.tiktokInbox == true {
                ReviewRow(label: "Sends to", value: "TikTok Inbox")
                ReviewNote(text: "Finish publishing from the notification in your TikTok inbox.")
            } else {
                ReviewRow(label: "Who can view", value: form.tiktokPrivacy?.composerLabel ?? "Not chosen",
                          attention: form.tiktokPrivacy == nil)
                ReviewRow(label: "Comments", value: form.tiktokAllowComments ? "On" : "Off")
                if composer.video?.isPhoto != true {
                    if form.tiktokAllowDuet == form.tiktokAllowStitch {
                        ReviewRow(label: "Duet · Stitch", value: form.tiktokAllowDuet ? "On" : "Off")
                    } else {
                        ReviewRow(label: "Duet", value: form.tiktokAllowDuet ? "On" : "Off")
                        ReviewRow(label: "Stitch", value: form.tiktokAllowStitch ? "On" : "Off")
                    }
                }
                if composer.video?.isPhoto != true {
                    ReviewRow(label: "AI-generated", value: form.tiktokAIGenerated ? "Yes" : "No")
                }
                if form.tiktokBrandedContent {
                    ReviewRow(label: "Label", value: "Paid partnership")
                } else if form.tiktokYourBrand {
                    ReviewRow(label: "Label", value: "Promotional content")
                }
                ReviewNote(text: "TikTok may take a few minutes to process your post.")
            }
        case .youtube:
            if let title = composer.selectedYouTubeTitle {
                ReviewRow(label: "Title", value: title, stacked: true)
            }
            ReviewRow(label: "Visibility", value: form.youtubeVisibility.composerLabel)
            ReviewRow(label: "Made for kids", value: form.youtubeMadeForKids ? "Yes" : "No")
        default:
            EmptyView()
        }
    }
}

private struct ReviewSection<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.footnote.weight(.semibold)).foregroundStyle(Post0Design.muted)
                .padding(.horizontal, 4)
            ReviewCard { content }
        }
    }
}

private struct ReviewCard<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
    }
}

/// One setting on the review screen: label on the left, a single-line value on the right.
/// Long values such as a title sit under their label instead.
private struct ReviewRow: View {
    let label: String
    let value: String
    var stacked = false
    var attention = false
    var divided = true
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        VStack(spacing: 0) {
            if divided { Divider().padding(.leading, 16) }
            Group {
                if stacked || typeSize.isAccessibilitySize {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(label).font(.footnote).foregroundStyle(Post0Design.muted)
                        Text(value)
                            .font(.subheadline.weight(attention ? .semibold : .regular))
                            .foregroundStyle(attention ? Post0Design.attention : Post0Design.ink)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.vertical, 10)
                } else {
                    HStack(spacing: 12) {
                        Text(label).font(.subheadline)
                        Spacer(minLength: 8)
                        Text(value)
                            .font(.subheadline.weight(attention ? .semibold : .regular))
                            .foregroundStyle(attention ? Post0Design.attention : Post0Design.muted)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    .frame(minHeight: Post0Design.touchTarget)
                }
            }
            .padding(.horizontal, 16)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct ReviewNote: View {
    let text: String

    var body: some View {
        VStack(spacing: 0) {
            Divider().padding(.leading, 16)
            Text(text)
                .font(.footnote)
                .foregroundStyle(Post0Design.muted)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16).padding(.vertical, 10)
        }
    }
}

@MainActor
private struct PostResultView: View {
    let isOnboarding: Bool
    @ObservedObject var composer: ComposerViewModel
    let onDone: () -> Void
    let onRetry: (Set<AccountID>) -> Void
    @Environment(\.requestReview) private var requestReview
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var countedSuccess = false

    private var retryable: Set<AccountID> {
        composer.publishState?.retryableAccounts ?? []
    }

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
            return hasAcceptedDestination ? "Some posts failed" : "Post needs attention"
        }
        if needsStatusCheck { return "Check your post status" }
        if isClearSuccess, composer.scheduledFor != nil { return "Post scheduled" }
        return isClearSuccess ? "Your post is on its way" : "Post needs attention"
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
                SeagullMascot(pose: isClearSuccess ? (isOnboarding ? .cheering : .flying) : .standing, size: 128)
                    .overlay(alignment: .bottomTrailing) {
                        Image(systemName: isClearSuccess ? "checkmark.circle.fill" : "exclamationmark.circle.fill")
                            .font(.title).foregroundStyle(isClearSuccess ? Post0Design.success : Post0Design.attention)
                            .background(Post0Design.card, in: Circle())
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.top, 15)
                    .accessibilityHidden(true)
                Text(resultHeading)
                    .font(.system(.title, design: .rounded, weight: .bold))
                    .tracking(-0.6)
                    .accessibilityIdentifier("firstPostResultScreen")
                if !isClearSuccess {
                    Text(retryable.isEmpty ? "Check the post on each channel before trying again." : "Review failed posts before retrying.")
                        .foregroundStyle(Post0Design.muted)
                }
                VStack(spacing: 0) {
                    ForEach(resultAccounts) { account in
                        let layout = typeSize.isAccessibilitySize
                            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                            : AnyLayout(HStackLayout(spacing: 12))
                        layout {
                            ChannelIcon(asset: account.provider.badgeAssetName, size: 31)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(account.provider.displayName).font(.body.weight(.semibold))
                                Text(status(for: account)).font(.subheadline).foregroundStyle(Post0Design.muted)
                            }
                            if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
                            if retryable.contains(account.id) {
                                Button("Retry") { onRetry([account.id]) }
                                    .buttonStyle(Post0SecondaryButtonStyle())
                                    .fixedSize(horizontal: !typeSize.isAccessibilitySize, vertical: false)
                                    .accessibilityLabel("Retry " + account.provider.displayName)
                                    .accessibilityIdentifier("retry." + account.id.rawValue)
                            } else if case .published = composer.publishState?.destinations[account.id] {
                                Image(systemName: "checkmark.circle.fill").foregroundStyle(Post0Design.success)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                        if account.id != resultAccounts.last?.id { Divider().padding(.leading, 58) }
                    }
                }
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.bottom, 24)
            .frame(maxWidth: .infinity)
        }
        .onboardingHeader(isOnboarding) { Color.clear.frame(height: Post0Design.touchTarget) }
        .pinnedActions {
            FirstPostPrimaryButton(
                title: hasAcceptedDestination || retryable.isEmpty ? "Continue" : "Edit and retry",
                enabled: true,
                action: hasAcceptedDestination || retryable.isEmpty ? onDone : { onRetry(retryable) }
            )
        }
        .foregroundStyle(Post0Design.ink)
        .background(Post0Design.canvas.ignoresSafeArea())
        .task(id: isClearSuccess) { await askForReviewAfterSuccess() }
    }

    /// Asks for a rating once the post reached every chosen channel, after the
    /// success screen has had a moment on screen.
    private func askForReviewAfterSuccess() async {
        guard isClearSuccess, !countedSuccess else { return }
        countedSuccess = true
        guard AppReviewRequestPolicy().recordSuccessfulPost() else { return }
        do {
            try await Task.sleep(for: .milliseconds(UIAccessibility.isVoiceOverRunning ? 6_000 : 2_500))
        } catch {
            return
        }
        guard scenePhase == .active, isClearSuccess, await AppReviewRequest.shouldRequest() else { return }
        requestReview()
    }

    private func status(for account: ConnectedAccount) -> String {
        guard let state = composer.publishState?.destinations[account.id] else { return "Status unavailable" }
        switch state {
        case .pending: return "Waiting"
        case .submitting: return "Sending to platform"
        case .accepted: return composer.scheduledFor?.formatted(date: .abbreviated, time: .shortened) ?? "Accepted by Post0"
        case .processing: return "Processing on platform"
        case .published: return "Published"
        case .failed(_, let reason, _): return "Failed: \(reason)"
        case .outcomeUnknown: return "Status not confirmed"
        case .cancelled: return "Cancelled"
        }
    }
}
