import AuthenticationServices
import Combine
import Foundation
import OSLog
import PhotosUI
import Post0Today
import SwiftUI

enum FixtureScenario: String {
    case signedOut
    case historyLoaded
    case historyPublished
    case historyEmpty
    case historyLoading
    case historyFailure
    case composerBlank
    case composerPhotos
    case composerPrepared
    case composerUploading
    case composerResults
    case postResultSuccess, postResultFailed, postResultPartial
    case onboardingWelcome
    case onboardingHeardFrom
    case onboardingConnect
    case onboardingConnectEmpty
    case onboardingCompose
    case onboardingSchedule
    case onboardingReview
    case onboardingResult
    case onboardingResultSuccess
    case onboardingResultFailed
    case inspirationLoaded
    case inspirationEmpty
    case inspirationLoading
    case inspirationFailure

    init?(arguments: [String]) {
        guard let flag = arguments.firstIndex(of: "-post0FixtureScenario"),
              arguments.indices.contains(flag + 1),
              let scenario = Self(rawValue: arguments[flag + 1]) else {
            return nil
        }
        self = scenario
    }

    var isAuthenticated: Bool { self != .signedOut }
    var inspirationBehavior: FixtureInspirationTransport.Behavior {
        switch self {
        case .inspirationEmpty: .empty
        case .inspirationLoading: .loading
        case .inspirationFailure: .failing
        default: .library
        }
    }
    var isPostResult: Bool {
        self == .postResultSuccess || self == .postResultFailed || self == .postResultPartial
    }
    var isComposer: Bool {
        switch self {
        case .postResultSuccess, .postResultFailed, .postResultPartial,
             .composerBlank, .composerPhotos, .composerPrepared, .composerUploading, .composerResults,
             .onboardingCompose, .onboardingSchedule, .onboardingReview, .onboardingResult,
             .onboardingResultSuccess, .onboardingResultFailed: true
        default: false
        }
    }
}

@MainActor
final class AppModel: ObservableObject {
    private let logger = Logger(subsystem: "com.kittishane.post0", category: "authentication")
    let session: Post0Session
    let inspiration: InspirationLibrary
    let providerController = ProviderWebController()
    private(set) lazy var nativeAuthenticator = NativeAuthenticator(session: session)

    @Published private(set) var accounts: [ConnectedAccount] = []
    @Published private(set) var groupSnapshot: ChannelGroupsSnapshot?
    @Published var channelFilter: ChannelGroup?
    @Published private(set) var groupLoadFailed = false

    func refreshGroups() async {
        do { try await requestGroups(nil) }
        catch { if groupSnapshot == nil && !Task.isCancelled { groupLoadFailed = true } }
    }

    func requestGroups(_ update: ChannelGroupsSnapshot?) async throws {
        guard !isFixture, let scope = sessionScope else { return }
        let generation = sessionGeneration
        var request = URLRequest(url: session.configuration.apiURL(path: "integrations/channel-groups"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        if let update {
            request.httpMethod = "PUT"
            request.httpBody = try JSONEncoder().encode(update)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await session.send(request)
        guard isCurrentSession(generation, ownerScope: scope) else { throw SessionError.staleSession }
        if response.statusCode == 409, update != nil {
            await refreshGroups()
            throw SessionError.staleSession
        }
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        let result = try JSONDecoder().decode(ChannelGroupsSnapshot.self, from: data)
        guard scope.split(separator: "|").last.map(String.init) == result.organizationId else {
            throw SessionError.staleSession
        }
        guard result.revision >= (groupSnapshot?.revision ?? 0) else { return }
        groupLoadFailed = false
        groupSnapshot = result
        if let current = channelFilter, !current.id.hasPrefix("account:") {
            channelFilter = result.groups.first { $0.id == current.id }
        }
    }

    @Published private(set) var composer: ComposerViewModel?
    @Published private(set) var history: PublicationHistoryState = .idle {
        didSet { widgets?.historyDidChange(history) }
    }
    /// Set for the live app only. Fixtures and tests never write to the shared app group.
    private var widgets: TodayWidgetSync?
    /// Where a Home Screen widget tap should land, until the screen has opened it.
    @Published private(set) var todayLink: TodayLink?
    @Published private(set) var authenticatedOwnerRevision = 0
    @Published private(set) var isLoading = false
    @Published private(set) var connectingProvider: Provider?
    @Published var providerFlow: ProviderWebFlow?
    @Published var errorMessage: String?
    @Published var showsEmailSignIn = false
    @Published var guestWorkspaceToOffer: String?
    private(set) var canMergeGuest = false

    static func previousGuestWorkspace(scope: String?, member: BillingIdentity,
                                       hasChannels: Bool, hasDrafts: Bool, hasPosts: Bool) -> String? {
        guard hasChannels || hasDrafts || hasPosts, let scope,
              let guest = SessionState.authenticated.billingIdentity(for: scope),
              guest.memberID != member.memberID, guest.workspaceID != member.workspaceID else { return nil }
        return guest.workspaceID
    }

    private lazy var channelOrderStore = ChannelOrderStore(session: session)
    private let publishing: PublishingClient
    private let videos: VideoStore
    private let draftStore = LocalDraftStore()
    private var editingDraft: LocalDraft?
    private var sharedDrafts: [UUID: SharedDraft] = [:]
    private var draftRefresh: Task<Void, Never>?
    private var syncingID: UUID?
    private var draftClient: DraftClient { DraftClient(configuration: session.configuration, transport: session) }

    /// One channel's numbers for the Analytics tab, read live from the server each time.
    func analytics(channelID: String, days: Int) async throws -> [ChannelMetric] {
        guard !isFixture else { return [] }
        return try await AnalyticsClient(configuration: session.configuration, transport: session)
            .metrics(channelID: channelID, days: days)
    }
    private let fixtureDraftScope = "fixture-" + UUID().uuidString
    private var isFixture = false
    @Published private(set) var draftRefreshError: String?
    @Published private(set) var drafts: [LocalDraft] = []
    @Published private(set) var isWorkingOnDraft = false
    private let oauth = OAuthSession()
    private let pendingPublications = PendingPublicationStore()
    private var sessionGeneration = 0
    private var sessionScope: String?
    /// The workspace `accounts` was last loaded for, and nil while the workspace is changing. The share extension is only
    /// told about channels, and its waiting saves only sent, while this is the workspace on screen.
    private var channelsScope: String?
    /// Set when the share extension sends the person here to see what they saved.
    @Published var opensInspiration = false
    @Published private(set) var billingIdentity: BillingIdentity?
    var onboardingOwnerScope: String? { sessionScope }
    private var historyRefreshTask: Task<Void, Never>?
    private var historyRefreshID: UUID?
    private var historyRefreshGeneration: Int?
    private var historyRefreshOwner: String?

    init(configuration: SessionConfiguration, sharedSession: (any SharedSessionStoring)? = nil,
         inspirationTransport: (any InspirationTransport)? = nil,
         inspirationOutbox: InspirationOutbox? = nil, channelSnapshots: ChannelSnapshotStore? = nil) {
        let session = Post0Session(configuration: configuration, sharedSession: sharedSession)
        self.session = session
        publishing = PublishingClient(session: session)
        videos = VideoStore()
        inspiration = InspirationLibrary(
            client: InspirationClient(configuration: configuration, transport: inspirationTransport ?? session),
            outbox: inspirationOutbox, snapshots: channelSnapshots
        )
    }

    static func live() -> AppModel {
        do {
            let model = AppModel(configuration: try AppConfiguration.bundled().session,
                                 sharedSession: KeychainSharedSessionStore.bundled(),
                                 inspirationOutbox: .shared(), channelSnapshots: .shared())
            model.widgets = TodayWidgetSync()
            Post0Analytics.configure(frontend: model.session.configuration.frontendBaseURL)
            return model
        } catch {
            preconditionFailure("Invalid bundled Post0 configuration: \(error)")
        }
    }

    static func fixture(scenario: FixtureScenario = .historyLoaded) -> AppModel {
        do {
            let base = URL(string: "http://localhost:4007")!
            let configuration = try SessionConfiguration(
                frontendBaseURL: base,
                apiBaseURL: base.appendingPathComponent("api"),
                environment: .localhostDevelopment
            )
            let model = AppModel(configuration: configuration,
                                 inspirationTransport: FixtureInspirationTransport(scenario.inspirationBehavior))
            var accounts = [
                ConnectedAccount(id: try AccountID("fixture-instagram"), provider: .instagram,
                                 displayName: "Kodoku Tennis", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-tiktok"), provider: .tiktok,
                                 displayName: "Kodoku Tennis", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-youtube"), provider: .youtube,
                                 displayName: "Kodoku Tennis", availability: .ready)
            ]
            if scenario == .historyPublished {
                for provider in [Provider.facebook, .threads, .linkedin, .x] {
                    accounts.append(ConnectedAccount(id: try AccountID("fixture-\(provider.rawValue)"),
                                                     provider: provider, displayName: "Kodoku Tennis", availability: .ready))
                }
            }
            model.isFixture = true
            model.accounts = scenario == .onboardingConnectEmpty ? [] : accounts
            let now = Date()
            let window = PublicationWindow.recent(around: now)
            var calendarSamples: [PublicationRow] = []
            if ProcessInfo.processInfo.arguments.contains("-post0CalendarFirst") {
                let month = PostsMonth(containing: now, calendar: .current)
                let captions = ["Morning routine", "Spicy ramen", "My stream assistant", "Blush tutorial", "Sunrise run", "Kyoto at dusk"]
                for (index, day) in [1, 3, 5, 7, 7, 10, 14, 16, 17, 20, 23, 23, 27].enumerated() {
                    let time = month.days[day - 1].addingTimeInterval(TimeInterval((8 + index % 11) * 3600))
                    let account = accounts[index % accounts.count]
                    calendarSamples.append(PublicationRow(
                        id: try PostID("fixture-grid-\(index)"),
                        channel: PublicationChannel(id: account.id, name: "Studio", platform: .supported(account.provider), picture: nil),
                        preview: captions[index % captions.count], publishTime: time,
                        status: time > now ? .pending(scheduledFor: time) : .published, isRecurring: false
                    ))
                }
            }
            if scenario == .historyPublished {
                let examples = [
                    ("A quiet morning on court", "https://www.instagram.com/p/Post0Demo01/"),
                    ("Match point in slow motion", "https://www.tiktok.com/@post0demo/video/0000000000000000000"),
                    ("Weekend highlights", "https://www.youtube.com/watch?v=Post0Demo01"),
                    ("Serving under pressure", "https://www.facebook.com/post0demo/posts/00000000000"),
                    ("The perfect follow-through", "https://www.threads.com/@post0demo/post/Post0Demo01"),
                    ("Coaching the next generation", "https://www.linkedin.com/feed/update/urn:li:activity:00000000000"),
                    ("Last rally of the day", "https://x.com/post0demo/status/00000000000")
                ]
                for (index, account) in accounts.enumerated() {
                    let time = now.addingTimeInterval(-Double(index + 1) * 3600)
                    let platform = PublicationPlatform.supported(account.provider)
                    calendarSamples.append(PublicationRow(
                        id: try PostID("fixture-live-\(account.provider.rawValue)"),
                        channel: PublicationChannel(id: account.id, name: account.displayName, platform: platform, picture: nil),
                        preview: examples[index].0, publishTime: time, status: .published, isRecurring: false,
                        postURL: PublishingWire.publishedURL(examples[index].1, platform: platform),
                        hasVideo: index > 0
                    ))
                }
            }
            let snapshot = PublicationSnapshot(
                window: window,
                observedAt: now,
                rows: scenario == .historyPublished ? calendarSamples : [
                    PublicationRow(
                        id: try PostID("fixture-scheduled"),
                        channel: PublicationChannel(id: try AccountID("fixture-youtube"), name: "Kodoku Tennis", platform: .supported(.youtube), picture: nil),
                        preview: "Tomorrow's practice plan",
                        publishTime: now.addingTimeInterval(7_200),
                        status: .pending(scheduledFor: now.addingTimeInterval(7_200)),
                        isRecurring: false
                    ),
                    PublicationRow(
                        id: try PostID("fixture-processing"),
                        channel: PublicationChannel(id: try AccountID("fixture-tiktok"), name: "Kodoku Tennis", platform: .supported(.tiktok), picture: nil),
                        preview: "Match point in slow motion",
                        publishTime: now.addingTimeInterval(-900),
                        status: .processing,
                        isRecurring: false
                    ),
                    PublicationRow(
                        id: try PostID("fixture-published"),
                        channel: PublicationChannel(id: try AccountID("fixture-instagram"), name: "Kodoku Tennis", platform: .supported(.instagram), picture: nil),
                        preview: "A quiet morning on court",
                        publishTime: now.addingTimeInterval(-3_600),
                        status: .published,
                        isRecurring: false
                    ),
                    PublicationRow(
                        id: try PostID("fixture-failed"),
                        channel: PublicationChannel(id: try AccountID("fixture-youtube"), name: "Kodoku Tennis", platform: .supported(.youtube), picture: nil),
                        preview: "Weekend highlights",
                        publishTime: now.addingTimeInterval(-7_200),
                        status: .failed,
                        isRecurring: false
                    )
                ] + calendarSamples,
                omittedInvalidRowCount: 0
            )
            switch scenario {
            case .historyEmpty:
                model.history = .loaded(PublicationSnapshot(
                    window: window, observedAt: now, rows: [], omittedInvalidRowCount: 0
                ))
            case .historyLoading:
                model.history = .loading(previous: nil)
            case .historyFailure:
                model.history = .failed(previous: nil)
            default:
                model.history = .loaded(snapshot)
            }
            if scenario == .composerPhotos {
                let files = try ["FixturePhoto1", "FixtureVideoCover"].map { name -> LocalMedia.File in
                    guard let image = UIImage(named: name), let data = image.jpegData(compressionQuality: 0.9)
                    else { throw DomainError.invalidPhotos }
                    let url = URL.temporaryDirectory.appending(path: "fixture-\(name).jpg")
                    try data.write(to: url)
                    return LocalMedia.File(url: url, byteCount: Int64(data.count),
                                           width: Int(image.size.width), height: Int(image.size.height))
                }
                var form = ComposerFormState()
                form.text = "A quiet morning on court"
                form.tiktokPrivacy = .selfOnly // Prepared photo fixture with a previously selected audience.
                form.selectedAccountIDs = Set(accounts.prefix(2).map(\.id))
                let photos = try LocalMedia(id: VideoID("fixture-photos"), photos: files)
                model.composer = ComposerViewModel(accounts: accounts, video: photos, form: form)
            } else if scenario.isComposer {
                let prepared = scenario != .composerBlank && scenario != .onboardingCompose
                let video = prepared ? try LocalVideo(
                    id: VideoID("fixture-video"),
                    fileURL: URL(fileURLWithPath: "/tmp/court-highlights.mp4"),
                    byteCount: 24_600_000,
                    durationSeconds: 28,
                    pixelWidth: 1080,
                    pixelHeight: 1920
                ) : nil
                var form = ComposerFormState()
                if prepared {
                    form.text = "A quiet morning on court\nA few moments from today's practice."
                    form.tiktokPrivacy = .selfOnly
                    form.selectedAccountIDs = Set(accounts.map(\.id))
                }
                let hasSubmitted = scenario.isPostResult || scenario == .composerUploading || scenario == .composerResults
                    || scenario == .onboardingResult || scenario == .onboardingResultSuccess || scenario == .onboardingResultFailed
                var publishState: PublishState?
                if let video, hasSubmitted {
                    var state = PublishState(draft: try form.makeDraft(video: video, accounts: accounts))
                    try state.apply(.uploadStarted)
                    if scenario == .composerUploading {
                        try state.apply(.uploadProgress(0.62))
                    } else {
                        try state.apply(.uploadCompleted)
                        for account in accounts {
                            try state.apply(.submissionStarted(account.id))
                            try state.apply(.accepted(account.id, try PostID("fixture-result-\(account.provider.rawValue)")))
                        }
                        if scenario == .onboardingResultFailed || scenario == .postResultFailed {
                            for account in accounts {
                                try state.apply(.failed(account.id, "The channel rejected this video.", .editDraft))
                            }
                        } else if scenario == .onboardingResultSuccess || scenario == .postResultSuccess {
                            for account in accounts {
                                try state.apply(.published(account.id))
                            }
                        } else {
                            try state.apply(.published(accounts[0].id))
                            try state.apply(.processing(accounts[1].id))
                            try state.apply(.failed(accounts[2].id, "The channel rejected this video.", .editDraft))
                        }
                    }
                    publishState = state
                }
                model.composer = ComposerViewModel(
                    accounts: accounts,
                    video: video,
                    form: form,
                    publishState: publishState,
                    hasSubmitted: hasSubmitted,
                    isPublishing: scenario == .composerUploading
                )
            } else {
                model.composer = ComposerViewModel(accounts: model.accounts)
            }
            return model
        } catch {
            preconditionFailure("Invalid Post0 fixture: \(error)")
        }
    }

    func start() async {
        guard !isLoading, session.state == .signedOut else { return }
        isLoading = true
        defer { isLoading = false }
        async let cleanup = try? videos.cleanupAbandoned(keeping: [])
        let hasSession = await session.hasSavedSession()
        _ = await cleanup
        if !hasSession { widgets?.clear() }
        guard session.state == .signedOut else { return }
        guard hasSession else { return await session.discardSharedSession() }
        do {
            try await session.restore()
            try await refreshAccounts()
        } catch SessionError.authenticationRequired {
            return
        } catch {
            errorMessage = "Post0 could not be reached. Check your connection and try again."
        }
    }

    func beginSignIn() {
        errorMessage = nil
        showsEmailSignIn = true
    }

    /// Returns a message to show in the email form, or nil once signed in.
    func signInWithEmail(email: String, password: String) async -> String? {
        guard !isLoading else { return nil }
        isLoading = true
        defer { isLoading = false }
        do {
            try await nativeAuthenticator.signInWithEmail(email: email, password: password)
            try await refreshAccounts()
            showsEmailSignIn = false
            return nil
        } catch NativeAuthenticationError.emailSignInRejected(let message) {
            return message
        } catch {
            let nsError = error as NSError
            logger.error(
                "Email sign-in failed: domain=\(nsError.domain, privacy: .public) code=\(nsError.code)"
            )
            return "Sign-in could not be completed. Check your connection and try again."
        }
    }

    func continueWithGoogle() async {
        await performNativeSignIn { try await nativeAuthenticator.continueWithGoogle() }
    }

    func prepareAppleRequest(_ request: ASAuthorizationAppleIDRequest) {
        do {
            try nativeAuthenticator.prepareAppleRequest(request)
        } catch {
            errorMessage = "Apple sign-in could not be started. Try again."
        }
    }

    func completeAppleSignIn(_ result: Result<ASAuthorization, any Error>) async {
        await performNativeSignIn { try await nativeAuthenticator.completeAppleSignIn(result) }
    }

    func handleOpenURL(_ url: URL) async {
        if let link = TodayLink(url: url) {
            todayLink = link
            return
        }
        if InspirationWire.isOpenURL(url) {
            opensInspiration = true
            return
        }
        if nativeAuthenticator.handleGoogleCallback(url) { return }
        do {
            try await receiveCallback(url)
        } catch {
            errorMessage = "The callback was not accepted. Try connecting again."
        }
    }

    func consumeTodayLink() {
        todayLink = nil
    }

    /// The session ended without a sign-out here: revoked, or the account was deleted somewhere else.
    func sessionDidExpire() {
        widgets?.clear()
    }

    func appDidEnterBackground() {
        guard session.state != .expired else { return }
        widgets?.appDidEnterBackground(history)
    }

    func beginAccountConnection() {
        errorMessage = nil
        providerFlow = .connectAccounts
    }

    func beginProviderConnection(_ provider: Provider) {
        guard connectingProvider == nil, let initiatingScope = sessionScope else { return }
        connectingProvider = provider
        errorMessage = nil
        Task {
            defer { connectingProvider = nil }
            do {
                let authorizationURL = try await session.startConnection(for: provider)
                let callback = try await oauth.start(at: authorizationURL, callbackScheme: session.configuration.callbackScheme)
                guard session.configuration.completesConnection(callback, for: provider) else {
                    throw SessionError.invalidResponse
                }
                guard sessionScope == initiatingScope else { throw SessionError.staleSession }
                try await receiveCallback(callback, expectedScope: initiatingScope)
            } catch is CancellationError {
                return
            } catch SessionError.channelAccessDenied {
                errorMessage = "Post0 blocked this connection before sign-in. Contact support if this continues."
            } catch {
                errorMessage = "Could not connect \(provider.displayName). Please try again."
            }
        }
    }

    func beginGuestOnboarding() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        errorMessage = nil
        do {
            try await session.beginGuest()
            try await refreshAccounts()
        } catch {
            errorMessage = "Post0 could not start your workspace. Check your connection and try again."
        }
    }

    /// The answer is only for our own numbers, so setup never waits for it and a failure stays silent.
    func sendHeardFrom(_ source: HeardFromSource) {
        guard !isFixture else { return }
        Task { try? await session.sendHeardFrom(source) }
    }

    func finishWebSignIn() async {
        providerController.cancel()
        do {
            try await session.restore()
            try await refreshAccounts()
            providerFlow = nil
        } catch SessionError.authenticationRequired {
            errorMessage = "Finish signing in before continuing."
        } catch {
            errorMessage = "Post0 could not verify the session. Check your connection and try again."
        }
    }

    func handleProviderOutcome(_ outcome: ProviderWebOutcome) async {
        switch outcome {
        case .completed(.signedIn):
            await finishWebSignIn()
        case .completed(.accountsChanged):
            do {
                try await refreshAccounts()
                providerFlow = nil
            } catch {
                errorMessage = "Connected accounts could not be refreshed."
            }
        case .cancelled:
            providerFlow = nil
        case .failed:
            providerFlow = nil
            errorMessage = "The Post0 web flow could not be completed."
        }
    }

    func openExternalAuthorization(_ url: URL) async {
        do {
            let callback = try await oauth.start(at: url, callbackScheme: session.configuration.callbackScheme)
            try await receiveCallback(callback)
        } catch is CancellationError {
            return
        } catch {
            errorMessage = "Account authorization could not be completed."
        }
    }

    func receiveCallback(_ url: URL, expectedScope: String? = nil) async throws {
        guard try await session.receiveCallback(url) else { return }
        try await refreshAccounts(expectedScope: expectedScope)
        providerController.cancel()
        providerFlow = nil
    }

    func signOut() async {
        sessionGeneration &+= 1
        authenticatedOwnerRevision &+= 1
        historyRefreshTask?.cancel()
        historyRefreshTask = nil
        historyRefreshID = nil
        providerController.stopForSignOut()
        oauth.cancel()
        providerFlow = nil
        nativeAuthenticator.signOutGoogle()
        if let video = composer?.video {
            _ = try? await videos.discard(video)
        }
        await session.signOut()
        Post0Analytics.reset()
        publishing.clearSessionData()
        pendingPublications.clear()
        billingIdentity = nil
        guestWorkspaceToOffer = nil
        groupSnapshot = nil
        channelFilter = nil
        groupLoadFailed = false
        sessionScope = nil
        channelsScope = nil
        resetDraftSession()
        inspiration.reset()
        accounts = []
        history = .idle
        widgets?.clear()
        todayLink = nil
        composer = nil
    }

    private func performNativeSignIn(_ operation: () async throws -> Bool) async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        errorMessage = nil
        do {
            guard try await operation() else { return }
            try await refreshAccounts()
        } catch {
            let nsError = error as NSError
            logger.error(
                "Native sign-in failed: domain=\(nsError.domain, privacy: .public) code=\(nsError.code) description=\(nsError.localizedDescription, privacy: .public)"
            )
            errorMessage = "Sign-in could not be completed. Please try again."
        }
    }

    func importVideo(_ item: PhotosPickerItem) async throws -> LocalVideo {
        try await replaceMedia { try await videos.importPickerItem(item) }
    }

    func importPhotos(_ items: [PhotosPickerItem]) async throws -> LocalVideo {
        try await replaceMedia { try await videos.importPickerItems(items) }
    }

    private func replaceMedia(_ load: () async throws -> LocalVideo) async throws -> LocalVideo {
        guard let editor = composer else { throw CancellationError() }
        let previous = editor.video
        let imported = try await load()
        guard composer === editor, !Task.isCancelled else {
            await discardMedia(imported)
            throw CancellationError()
        }
        if let previous { await discardMedia(previous) }
        return imported
    }

    func discardMedia(_ media: LocalVideo) async {
        _ = try? await videos.discard(media)
    }

    func startNewPost() async {
        guard let previous = composer, !previous.isPublishing else { return }
        editingDraft = nil
        composer = ComposerViewModel(accounts: accounts)
        composer?.creatorClient = isFixture ? nil : publishing
        composer?.orderStore = channelOrderStore
        composer?.channelOrderScope = sessionScope
        if let video = previous.video { await discardMedia(video) }
    }

    func publish(_ draft: DraftPost, update: @escaping @MainActor (PublishState) -> Void) async throws {
        let generation = sessionGeneration
        guard let ownerScope = sessionScope else { throw CancellationError() }
        let submitted = editingDraft
        try await publishing.validateProviderRequirements(for: draft)
        try ensureCurrentSession(generation, ownerScope: ownerScope)
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        update(state)
        let lease = try await videos.acquireLease(for: draft.video)
        do {
            let media = try await publishing.upload(video: draft.video) { progress in
                guard self.isCurrentSession(generation, ownerScope: ownerScope) else { return }
                guard (try? state.apply(.uploadProgress(progress))) != nil else { return }
                update(state)
            }
            try ensureCurrentSession(generation, ownerScope: ownerScope)
            try state.apply(.uploadCompleted)
            update(state)
            let outcomes = try await publishing.publish(draft: draft, media: media, sourceDraft: submitted?.base) { event in
                guard self.isCurrentSession(generation, ownerScope: ownerScope) else { return }
                guard (try? state.apply(event)) != nil else { return }
                if case .accepted(let accountID, let postID) = event,
                   let destination = draft.destinations.first(where: { $0.account.id == accountID }) {
                    self.pendingPublications.save(PendingPublication(
                        ownerScope: ownerScope,
                        accountID: accountID.rawValue,
                        postID: postID.rawValue,
                        provider: destination.account.provider.rawValue,
                        accountName: destination.account.displayName,
                        submittedAt: Date()
                    ))
                }
                update(state)
            }
            try ensureCurrentSession(generation, ownerScope: ownerScope)
            var pending = outcomes.compactMapValues { outcome -> PostID? in
                if case .accepted(let postID) = outcome { return postID }
                return nil
            }
            if draft.scheduledFor != nil { pending.removeAll() }
            for attempt in 0..<5 where !pending.isEmpty {
                if attempt > 0 {
                    try await Task.sleep(for: .seconds(2))
                }
                let statuses: [AccountID: DestinationState]
                do {
                    statuses = try await publishing.statuses(for: pending, around: Date())
                } catch {
                    break
                }
                try ensureCurrentSession(generation, ownerScope: ownerScope)
                for (account, status) in statuses {
                    switch status {
                    case .processing:
                        try? state.apply(.processing(account))
                    case .published:
                        try? state.apply(.published(account))
                        if let postID = pending.removeValue(forKey: account) {
                            pendingPublications.remove(postID: postID.rawValue)
                        }
                    case .failed(_, let reason, let recovery):
                        try? state.apply(.failed(account, reason, recovery))
                        if let postID = pending.removeValue(forKey: account) {
                            pendingPublications.remove(postID: postID.rawValue)
                        }
                    default:
                        continue
                    }
                    update(state)
                }
            }
            try await videos.releaseLease(lease)
            if let submitted, isCurrentSession(generation, ownerScope: ownerScope),
               outcomes.values.allSatisfy({ if case .accepted = $0 { true } else { false } }) {
                // Acceptance consumes the server version atomically. Never issue a second DELETE.
                editingDraft = nil
                let failed = state.destinations.compactMap { id, status -> AccountID? in
                    if case .failed = status { return id }
                    return nil
                }
                if !failed.isEmpty, var form = composer?.form {
                    form.selectedAccountIDs = Set(failed)
                    let copy = try? await draftStore.save(ownerScope: ownerScope, form: form,
                        video: draft.video, status: .failed, receipts: media.files)
                    guard isCurrentSession(generation, ownerScope: ownerScope) else { return }
                    editingDraft = copy
                    if copy == nil {
                        errorMessage = "Couldn’t save the failed channels for retry. Check your post history."
                    }
                }
                if failed.isEmpty || editingDraft != nil {
                    try? await draftStore.delete(ownerScope: ownerScope, id: submitted.id)
                }
                guard isCurrentSession(generation, ownerScope: ownerScope) else { return }
                sharedDrafts[submitted.id] = nil
                drafts.removeAll { $0.id == submitted.id }
                Task {
                    await draftRefresh?.value
                    if isCurrentSession(generation, ownerScope: ownerScope) { await reloadDrafts() }
                }
            }
            Task { await self.refreshHistory() }
        } catch {
            if case .uploading = state.upload {
                try? state.apply(.uploadFailed)
                update(state)
            }
            try? await videos.releaseLease(lease)
            throw error
        }
    }

    func providerPage() throws -> ProviderWebPage? {
        guard let providerFlow else { return nil }
        return try ProviderWebRouter(configuration: session.configuration).page(for: providerFlow)
    }

    func changeWorkspace(_ change: Post0Session.WorkspaceChange, from scope: String) async throws {
        guard let member = billingIdentity, scope == sessionScope, !isLoading, connectingProvider == nil,
              !isWorkingOnDraft, syncingID == nil, composer?.isPublishing != true,
              composer?.isImportingMedia != true else { throw SessionError.staleSession }
        let generation = sessionGeneration
        isLoading = true
        defer { isLoading = false }
        draftRefresh?.cancel()
        await draftRefresh?.value
        try ensureCurrentSession(generation, ownerScope: scope)
        let knownChannels = channelsScope
        channelsScope = nil
        await session.identify(scope: nil)
        let active: String
        do {
            active = try await session.changeWorkspace(change, scope: scope)
        } catch {
            if generation == sessionGeneration {
                channelsScope = knownChannels
                await session.identify(scope: scope)
            }
            throw error
        }
        try ensureCurrentSession(generation, ownerScope: scope)
        let expected = "\(member.memberID)|\(active)"
        do {
            switch change {
            case .delete:
                UserDefaults.standard.removeObject(forKey: workspaceKey(member.memberID))
                try await draftStore.eraseAll(ownerScope: scope)
            case .merge(let source):
                try await draftStore.moveDrafts(from: "\(member.memberID)|\(source.id)", to: scope)
            }
        } catch {
            errorMessage = "The change was saved, but Post0 couldn’t update your drafts on this device."
        }
        do {
            try ensureCurrentSession(generation, ownerScope: scope)
            try await refreshAccounts(expectedScope: expected)
        } catch {
            if generation == sessionGeneration, active != member.workspaceID { await session.expireWorkspaceSession() }
            throw error
        }
    }

    func switchWorkspace(to id: String, from scope: String) async throws {
        guard let user = billingIdentity?.memberID, scope == sessionScope, !isLoading, connectingProvider == nil,
              !isWorkingOnDraft, composer?.isPublishing != true,
              composer?.isImportingMedia != true else { throw SessionError.staleSession }
        let generation = sessionGeneration
        isLoading = true
        defer { isLoading = false }
        let expected = "\(user)|\(id)"
        guard let previous = scope.split(separator: "|").last else { throw SessionError.staleSession }
        let knownChannels = channelsScope
        channelsScope = nil
        await session.identify(scope: nil)
        do {
            try await session.selectWorkspace(id)
            try await refreshAccounts(expectedScope: expected)
        } catch {
            // Never leave the old composer pointed at a different workspace.
            if generation == sessionGeneration, sessionScope == scope {
                do {
                    try await session.selectWorkspace(String(previous))
                    guard try await publishing.identityScope() == scope else { throw SessionError.staleSession }
                    channelsScope = knownChannels
                    await session.identify(scope: scope)
                } catch {
                    if generation == sessionGeneration { await session.expireWorkspaceSession() }
                }
            }
            throw error
        }
    }

    private func workspaceKey(_ member: String) -> String {
        "lastWorkspace.\(session.configuration.apiBaseURL.absoluteString).\(member)"
    }

    func removeChannel(_ id: AccountID, scope: String) async throws {
        guard scope == sessionScope, !isLoading, !isWorkingOnDraft, connectingProvider == nil,
              composer?.isPublishing != true, accounts.contains(where: { $0.id == id }) else {
            throw SessionError.staleSession
        }
        isLoading = true
        defer { isLoading = false }
        try await session.removeChannel(id, expectedScope: scope)
        try await refreshAccounts(expectedScope: scope)
        guard !accounts.contains(where: { $0.id == id }) else { throw SessionError.invalidResponse }
    }

    func eraseDeletedAccountDrafts(scope: String, workspaceIDs: [String]) async {
        guard let member = scope.split(separator: "|").first else { return }
        UserDefaults.standard.removeObject(forKey: workspaceKey(String(member)))
        draftRefresh?.cancel()
        for owner in Set([scope] + workspaceIDs.map({ "\(member)|\($0)" })) {
            do { try await draftStore.eraseAll(ownerScope: owner) }
            catch { logger.error("Failed to clear local draft data after account deletion") }
        }
    }

    func renameChannel(_ account: ConnectedAccount, name: String) async throws {
        guard let scope = sessionScope, accounts.contains(account), !isFixture,
              PublishingWire.validIdentifier(account.id.rawValue) else { throw SessionError.staleSession }
        let path = "integrations/\(account.id.rawValue)/custom-name"
        var request = URLRequest(url: session.configuration.apiURL(path: path))
        request.httpMethod = "PUT"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["name": name.trimmingCharacters(in: .whitespacesAndNewlines)])
        let (_, response) = try await session.send(request)
        guard scope == sessionScope, (200...299).contains(response.statusCode) else { throw SessionError.invalidResponse }
        try await refreshAccounts(expectedScope: scope)
    }

    // One list reload per batch, including when individual providers fail.
    func refreshChannelInfo(_ channels: [ConnectedAccount]) async throws -> Int {
        guard let scope = sessionScope, !isFixture else { throw SessionError.staleSession }
        struct Result: Decodable { let refreshed: Bool }
        var count = 0
        for account in channels where account.canRefreshInfo {
            try Task.checkCancellation()
            guard scope == sessionScope, accounts.contains(account),
                  PublishingWire.validIdentifier(account.id.rawValue) else { throw SessionError.staleSession }
            let path = "integrations/\(account.id.rawValue)/refresh-information"
            var request = URLRequest(url: session.configuration.apiURL(path: path))
            request.httpMethod = "POST"
            if let (data, response) = try? await session.send(request),
               (200...299).contains(response.statusCode),
               (try? JSONDecoder().decode(Result.self, from: data))?.refreshed == true { count += 1 }
        }
        try await refreshAccounts(expectedScope: scope)
        return count
    }

    func setChannelPaused(_ id: AccountID, paused: Bool, scope: String) async throws {
        guard scope == sessionScope, !isLoading, !isWorkingOnDraft, connectingProvider == nil,
              composer?.isPublishing != true, accounts.contains(where: { $0.id == id }) else {
            throw SessionError.staleSession
        }
        isLoading = true
        defer { isLoading = false }
        try await session.setPaused(paused, account: id)
        try await refreshAccounts(expectedScope: scope)
        guard let updated = accounts.first(where: { $0.id == id }),
              (updated.availability == .paused) == paused else { throw SessionError.invalidResponse }
    }

    private func refreshAccounts(expectedScope: String? = nil) async throws {
        let requestedGeneration = sessionGeneration
        var refreshedScope = try await publishing.identityScope()
        guard requestedGeneration == sessionGeneration else { throw CancellationError() }
        let guestScope = billingIdentity == nil ? sessionScope : nil
        if expectedScope == nil, let member = session.state.billingIdentity(for: refreshedScope),
           billingIdentity?.memberID != member.memberID,
           let preferred = UserDefaults.standard.string(forKey: workspaceKey(member.memberID)),
           preferred != member.workspaceID {
            let memberships = try await SettingsProfile.load(session: session, ownerScope: refreshedScope)
            guard requestedGeneration == sessionGeneration else { throw CancellationError() }
            if memberships.choices.contains(where: { $0.id == preferred }) {
                try await session.selectWorkspace(preferred)
                refreshedScope = try await publishing.identityScope()
                guard refreshedScope == "\(member.memberID)|\(preferred)",
                      requestedGeneration == sessionGeneration else { throw SessionError.staleSession }
            }
        }
        if let expectedScope, expectedScope != refreshedScope { throw SessionError.staleSession }
        // Fetch before discarding the old workspace so a failed switch can roll back.
        let staged = expectedScope == nil ? nil : try await publishing.accounts()
        guard requestedGeneration == sessionGeneration else { throw CancellationError() }
        var previousGuest = session.state.billingIdentity(for: refreshedScope).flatMap { member in
            Self.previousGuestWorkspace(scope: guestScope, member: member, hasChannels: !accounts.isEmpty,
                                        hasDrafts: !drafts.isEmpty, hasPosts: history.snapshot?.rows.isEmpty == false)
        }
        canMergeGuest = false
        if let guestScope, let member = session.state.billingIdentity(for: refreshedScope),
           guestScope != refreshedScope, let guest = SessionState.authenticated.billingIdentity(for: guestScope) {
            let profile = try await SettingsProfile.load(session: session, ownerScope: refreshedScope)
            guard requestedGeneration == sessionGeneration else { throw CancellationError() }
            let retained = profile.choices.contains { $0.id == guest.workspaceID }
            if !retained {
                previousGuest = nil
            } else if let options = try? await session.workspaceActions(scope: refreshedScope) {
                guard requestedGeneration == sessionGeneration else { throw CancellationError() }
                canMergeGuest = options.mergeSources.contains { $0.id == guest.workspaceID }
                if canMergeGuest { previousGuest = guest.workspaceID }
            }
            let destination = retained ? "\(member.memberID)|\(guest.workspaceID)" : refreshedScope
            draftRefresh?.cancel()
            try await draftStore.moveDrafts(from: guestScope, to: destination)
            guard requestedGeneration == sessionGeneration else { throw CancellationError() }
        }
        if sessionScope != refreshedScope {
            // The first load after launch keeps what the widgets have until the new posts replace it.
            if sessionScope != nil { widgets?.clear() }
            groupSnapshot = nil
            channelFilter = nil
            groupLoadFailed = false
            guestWorkspaceToOffer = previousGuest
            sessionGeneration &+= 1
            authenticatedOwnerRevision &+= 1
            historyRefreshTask?.cancel()
            historyRefreshTask = nil
            historyRefreshID = nil
            pendingPublications.retain(ownerScope: refreshedScope)
            history = .idle
            resetDraftSession()
            inspiration.reset()
            publishing.clearSessionData(accounts: staged ?? [])
            accounts = []
            channelsScope = nil
            composer = nil
        }
        sessionScope = refreshedScope
        await session.identify(scope: refreshedScope)
        Post0Analytics.identify(scope: refreshedScope)
        // A guest can become a member without changing the user or workspace ID.
        billingIdentity = session.state.billingIdentity(for: refreshedScope)
        let generation = sessionGeneration
        Task { await self.refreshHistory() }
        let refreshed: [ConnectedAccount]
        if let staged { refreshed = staged }
        else { refreshed = try await publishing.accounts() }
        guard isCurrentSession(generation, ownerScope: refreshedScope) else { throw CancellationError() }
        accounts = refreshed
        channelsScope = refreshedScope
        Task { await self.syncInspirationWithShareExtension() }
        if let filter = channelFilter, filter.id.hasPrefix("account:") {
            channelFilter = filter.members(in: refreshed).first.map {
                ChannelGroup(id: filter.id, name: $0.displayName, ids: filter.ids)
            }
        } else if let channelFilter, channelFilter.members(in: refreshed).isEmpty { self.channelFilter = nil }
        Task { await self.refreshGroups() }
        if let member = billingIdentity {
            UserDefaults.standard.set(member.workspaceID, forKey: workspaceKey(member.memberID))
        }
        Task { await self.refreshWorkspaceDrafts() }
        if let composer {
            composer.replaceAccounts(refreshed)
        } else {
            composer = ComposerViewModel(accounts: refreshed)
            composer?.creatorClient = isFixture ? nil : publishing
            composer?.orderStore = channelOrderStore
            composer?.channelOrderScope = sessionScope
        }
        await reconcileSavedPublications()
    }

    func syncInspirationWithShareExtension() async {
        guard !isFixture, let scope = sessionScope, channelsScope == scope else { return }
        await inspiration.syncWithShareExtension(scope: scope, channels: accounts.map(\.summary)) {
            channelsScope == scope
        }
    }

    // A merge can finish on the web, on another phone, or while this app is closing.
    // Retry on sign-in, workspace refresh and foreground, not on every draft edit.
    func refreshWorkspaceDrafts() async {
        guard let scope = draftScope else { return }
        let generation = sessionGeneration
        if !isFixture, billingIdentity != nil,
           let sources = try? await session.mergedDraftScopes(scope: scope), !sources.isEmpty {
            await draftRefresh?.value
            for source in sources {
                guard isCurrentSession(generation, ownerScope: scope) else { return }
                do { try await draftStore.moveDrafts(from: source, to: scope) }
                catch { errorMessage = "Couldn’t restore all merged drafts. Pull to refresh and try again." }
            }
        }
        guard !Task.isCancelled, generation == sessionGeneration else { return }
        await reloadDrafts()
    }

    func refreshPublicationStatuses() async {
        Task { await self.refreshWorkspaceDrafts() }
        await refreshHistory()
        await reconcileSavedPublications()
    }

    func scheduleChanged(_ original: PublicationRow, replacement: PublicationRow?) async {
        if isFixture, let snapshot = history.snapshot {
            let rows = snapshot.rows.compactMap { $0.id == original.id ? replacement : $0 }
            history = .loaded(PublicationSnapshot(window: snapshot.window, observedAt: Date(),
                rows: rows, omittedInvalidRowCount: snapshot.omittedInvalidRowCount))
        } else {
            if let task = historyRefreshTask { await task.value }
            await refreshHistory()
        }
    }

    func history(in window: PublicationWindow) async throws -> PublicationSnapshot {
        if isFixture {
            return PublicationSnapshot(window: window, observedAt: Date(),
                rows: history.snapshot?.rows.filter { window.contains($0.publishTime) } ?? [],
                omittedInvalidRowCount: 0)
        }
        guard let owner = sessionScope else { throw CancellationError() }
        let generation = sessionGeneration
        let result = try await publishing.history(in: window)
        try ensureCurrentSession(generation, ownerScope: owner)
        return result
    }

    func refreshHistory() async {
        guard let ownerScope = sessionScope else { return }
        let generation = sessionGeneration
        if historyRefreshGeneration == generation,
           historyRefreshOwner == ownerScope,
           let historyRefreshTask {
            await historyRefreshTask.value
            return
        }

        let previous = history.snapshot
        history = .loading(previous: previous)
        let refreshID = UUID()
        historyRefreshID = refreshID
        historyRefreshGeneration = generation
        historyRefreshOwner = ownerScope
        let window = PublicationWindow.recent(around: Date())
        let task = Task { [weak self] in
            guard let self else { return }
            do {
                let snapshot = try await self.publishing.history(in: window)
                try Task.checkCancellation()
                guard self.isCurrentSession(generation, ownerScope: ownerScope),
                      self.historyRefreshID == refreshID else { return }
                self.history = .loaded(snapshot)
                self.reconcilePendingPublications(using: snapshot, ownerScope: ownerScope, generation: generation)
            } catch is CancellationError {
                guard self.isCurrentSession(generation, ownerScope: ownerScope),
                      self.historyRefreshID == refreshID else { return }
                self.history = previous.map(PublicationHistoryState.loaded) ?? .idle
            } catch {
                guard self.isCurrentSession(generation, ownerScope: ownerScope),
                      self.historyRefreshID == refreshID else { return }
                self.history = .failed(previous: previous)
            }
            guard self.isCurrentSession(generation, ownerScope: ownerScope),
                  self.historyRefreshID == refreshID else { return }
            self.historyRefreshTask = nil
            self.historyRefreshID = nil
            self.historyRefreshGeneration = nil
            self.historyRefreshOwner = nil
        }
        historyRefreshTask = task
        await task.value
    }

    private func reconcileSavedPublications() async {
        let generation = sessionGeneration
        guard let ownerScope = sessionScope else { return }
        let saved = pendingPublications.load().filter { $0.ownerScope == ownerScope }
        for publication in saved {
            guard accounts.contains(where: {
                $0.id.rawValue == publication.accountID && $0.provider.rawValue == publication.provider
            }),
            let accountID = try? AccountID(publication.accountID),
            let postID = try? PostID(publication.postID) else { continue }
            do {
                let statuses = try await publishing.statuses(
                    for: [accountID: postID],
                    around: publication.submittedAt
                )
                guard isCurrentSession(generation, ownerScope: ownerScope) else { return }
                switch statuses[accountID] {
                case .published:
                    composer?.applyRecoveredStatus(.published(postID), account: accountID, postID: postID)
                    pendingPublications.remove(postID: publication.postID)
                case .failed(_, let reason, _):
                    let failed = DestinationState.failed(postID: postID, reason: reason, recovery: .inspectStatus)
                    composer?.applyRecoveredStatus(failed, account: accountID, postID: postID)
                    pendingPublications.remove(postID: publication.postID)
                default: break
                }
            } catch {}
        }
    }

    private func reconcilePendingPublications(
        using snapshot: PublicationSnapshot,
        ownerScope: String,
        generation: Int
    ) {
        guard isCurrentSession(generation, ownerScope: ownerScope) else { return }
        let current = pendingPublications.load().filter { $0.ownerScope == ownerScope }
        for publication in current {
            guard let row = snapshot.rows.first(where: {
                $0.id.rawValue == publication.postID &&
                $0.channel.id.rawValue == publication.accountID &&
                !$0.isRecurring && platform($0.channel.platform, matches: publication.provider)
            }), let accountID = try? AccountID(publication.accountID),
               let postID = try? PostID(publication.postID) else { continue }
            switch row.status {
            case .published:
                composer?.applyRecoveredStatus(.published(postID), account: accountID, postID: postID)
                pendingPublications.remove(postID: publication.postID)
            case .failed:
                let reason = "The platform could not publish this post. Review it in Post0."
                composer?.applyRecoveredStatus(
                    .failed(postID: postID, reason: reason, recovery: .inspectStatus),
                    account: accountID,
                    postID: postID
                )
                pendingPublications.remove(postID: publication.postID)
            default:
                continue
            }
        }
    }

    private func platform(_ platform: PublicationPlatform, matches provider: String) -> Bool {
        guard case .supported(let value) = platform else { return false }
        return value.rawValue == provider
    }

    private func isCurrentSession(_ generation: Int, ownerScope: String) -> Bool {
        generation == sessionGeneration && sessionScope == ownerScope
    }

    private func ensureCurrentSession(_ generation: Int, ownerScope: String) throws {
        guard isCurrentSession(generation, ownerScope: ownerScope) else { throw CancellationError() }
    }
}

extension AppModel {
    private var draftScope: String? { isFixture ? fixtureDraftScope : sessionScope }

    private func resetDraftSession() {
        draftRefresh?.cancel()
        draftRefresh = nil
        draftRefreshError = nil
        syncingID = nil
        drafts = []
        sharedDrafts = [:]
        editingDraft = nil
    }

    func reloadDrafts() async {
        guard let owner = draftScope else { return }
        if let draftRefresh {
            await draftRefresh.value
            return
        }
        let generation = sessionGeneration
        let task = Task {
            defer { if sessionGeneration == generation { draftRefresh = nil } }
            do {
                let local = try await draftStore.list(ownerScope: owner)
                guard sessionGeneration == generation else { return }
                if isFixture { drafts = local; return }
                if drafts.isEmpty { drafts = local }
                let remote = try await draftClient.list()
                try ensureCurrentSession(generation, ownerScope: owner)
                draftRefreshError = nil
                sharedDrafts = Dictionary(uniqueKeysWithValues: remote.map { ($0.localID, $0) })
                var visible = remote.map { $0.summary(configuration: session.configuration) }
                for var draft in local {
                    try ensureCurrentSession(generation, ownerScope: owner)
                    let current = remote.first { $0.id == (draft.base?.id ?? draft.id.uuidString) }
                    if draft.syncStatus == .synced {
                        if current?.reference == draft.base, current?.editable == true,
                           let i = visible.firstIndex(where: { $0.base == draft.base }) {
                            visible[i] = draft
                        } else {
                            try? await draftStore.evict(ownerScope: owner, cached: draft)
                        }
                        continue
                    }
                    // Shared drafts currently discard frame timestamps. Never overwrite
                    // a cloud draft with an incomplete copy or lose the local selection.
                    let canRetry = !draft.hasLocalCover && draft.syncStatus != .failed && editingDraft?.id != draft.id &&
                        !isWorkingOnDraft && !draft.selectedAccountIDs.isEmpty
                    if current?.reference != draft.base && (current == nil || !canRetry) {
                        draft.syncStatus = .conflict
                    } else if draft.hasLocalCover && draft.syncStatus != .failed {
                        draft.syncStatus = .device
                    } else if draft.selectedAccountIDs.isEmpty {
                        draft.syncStatus = .needsChannel
                    } else if canRetry {
                        syncingID = draft.id
                        do {
                            let result = try await push(draft, owner: owner, generation: generation)
                            try ensureCurrentSession(generation, ownerScope: owner)
                            sharedDrafts[result.localID] = result
                            draft.syncStatus = .synced
                            draft.base = result.reference
                        } catch DraftSyncError.stale {
                            draft.syncStatus = .conflict
                        } catch DraftSyncError.invalid {
                            draft.syncStatus = .failed
                        } catch {
                            draft.syncStatus = current?.reference == draft.base ? .pending : .conflict
                        }
                        try ensureCurrentSession(generation, ownerScope: owner)
                        syncingID = nil
                    }
                    if draft.syncStatus != .conflict, let current {
                        visible.removeAll { $0.base == current.reference }
                    }
                    visible.append(draft)
                }
                try ensureCurrentSession(generation, ownerScope: owner)
                drafts = visible.sorted { $0.updatedAt > $1.updatedAt }
            } catch is CancellationError {
                return
            } catch {
                if generation == sessionGeneration {
                    draftRefreshError = "Shared drafts unavailable. Showing saved copies."
                }
            }
        }
        draftRefresh = task
        await task.value
    }

    private func push(_ draft: LocalDraft, owner: String, generation: Int) async throws -> SharedDraft {
        let local = try await draftStore.restore(ownerScope: owner, id: draft.id, videos: videos)
        defer { if let video = local.video { Task { await discardMedia(video) } } }
        var files = try await draftStore.receipts(ownerScope: owner, id: draft.id)
        try ensureCurrentSession(generation, ownerScope: owner)
        if let video = local.video, files == nil {
            let uploaded = try await publishing.upload(video: video)
            files = uploaded.files
            try await draftStore.remember(ownerScope: owner, draft: draft, files: uploaded.files)
        }
        try ensureCurrentSession(generation, ownerScope: owner)
        let payload = try SharedDraft.Write(id: draft.id, base: draft.base, form: local.form,
                                            files: files ?? [], accounts: accounts)
        let saved = try await draftClient.save(payload)
        try await draftStore.acknowledge(ownerScope: owner, draft: draft, remote: saved)
        return saved
    }

    func saveDraft() async -> Bool {
        guard let owner = draftScope, let composer, !isWorkingOnDraft, composer.canSaveDraft else { return false }
        isWorkingOnDraft = true
        defer { isWorkingOnDraft = false }
        do {
            let status: DraftSyncStatus = isFixture || composer.form.coverMilliseconds != nil ? .device :
                (composer.form.selectedAccountIDs.isEmpty ? .needsChannel : .pending)
            let saved = try await draftStore.save(ownerScope: owner,
                id: editingDraft.flatMap { sharedDrafts[$0.id] == nil && $0.syncStatus != .conflict ? $0.id : nil },
                form: composer.form, video: composer.video, base: editingDraft?.base, status: status,
                receipts: composer.video.flatMap(publishing.savedFiles))
            guard owner == draftScope, self.composer === composer else { return false }
            if let current = editingDraft, current.syncStatus == .conflict {
                try? await draftStore.delete(ownerScope: owner, id: current.id)
            }
            guard owner == draftScope else { return false }
            drafts.removeAll { $0.id == saved.id || $0.id == editingDraft?.id }
            drafts.insert(saved, at: 0)
            await startNewPost()
            isWorkingOnDraft = false
            Task {
                await draftRefresh?.value
                if owner == draftScope { await reloadDrafts() }
            }
            return true
        } catch {
            errorMessage = "Couldn’t save your draft. Check available space and try again."
            return false
        }
    }

    func openDraft(_ draft: LocalDraft) async -> Bool {
        guard let owner = draftScope, !isWorkingOnDraft, draft.isEditable else { return false }
        isWorkingOnDraft = true
        defer { isWorkingOnDraft = false }
        do {
            if draft.syncStatus == .synced && !isFixture {
                await reloadDrafts()
            } else if syncingID == draft.id {
                await draftRefresh?.value
            }
            guard owner == draftScope, var current = draft.refreshed(in: drafts) else {
                throw DraftSyncError.stale
            }
            guard current.isEditable else { throw DraftSyncError.unsupported }
            let saved: RestoredDraft
            let files: [UploadedFile]?
            if let remote = sharedDrafts[current.id] {
                saved = try await draftClient.open(remote, videos: videos)
                files = remote.media.map { UploadedFile(id: $0.id, path: $0.path) }
            } else {
                saved = try await draftStore.restore(ownerScope: owner, id: current.id, videos: videos)
                files = try await draftStore.receipts(ownerScope: owner, id: current.id)
            }
            guard owner == draftScope else {
                if let video = saved.video { await discardMedia(video) }
                return false
            }
            if let files, let video = saved.video { publishing.reuse(files, for: video) }
            if current.syncStatus == .conflict { current.base = nil }
            let previous = composer?.video
            let restored = ComposerViewModel(accounts: accounts, video: saved.video, form: saved.form)
            restored.replaceAccounts(accounts)
            composer = restored
            composer?.creatorClient = isFixture ? nil : publishing
            composer?.orderStore = channelOrderStore
            composer?.channelOrderScope = sessionScope
            editingDraft = current
            if let previous { await discardMedia(previous) }
            return owner == draftScope
        } catch {
            errorMessage = (error as? DraftSyncError)?.localizedDescription ?? "Couldn’t open this draft. Check your connection and try again."
            return false
        }
    }

    func deleteDraft(id: UUID) async {
        guard let owner = draftScope, !isWorkingOnDraft,
              let draft = drafts.first(where: { $0.id == id }), draft.isEditable else { return }
        isWorkingOnDraft = true
        defer { isWorkingOnDraft = false }
        do {
            await draftRefresh?.value
            guard owner == draftScope, drafts.contains(draft) else { throw DraftSyncError.stale }
            if draft.syncStatus == .synced, let reference = draft.base {
                try await draftClient.delete(reference)
            }
            try await draftStore.delete(ownerScope: owner, id: id)
            guard owner == draftScope else { return }
            drafts.removeAll { $0.id == id }
            sharedDrafts[id] = nil
            await reloadDrafts()
        } catch {
            errorMessage = (error as? DraftSyncError)?.localizedDescription ?? "Couldn’t remove this draft. Refresh and try again."
        }
    }
}
