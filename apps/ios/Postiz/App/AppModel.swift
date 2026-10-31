import AuthenticationServices
import Combine
import Foundation
import OSLog
import PhotosUI
import SwiftUI

enum FixtureScenario: String {
    case signedOut
    case historyLoaded
    case historyEmpty
    case historyLoading
    case historyFailure
    case composerBlank
    case composerPrepared
    case composerUploading
    case composerResults
    case onboardingWelcome
    case onboardingConnect
    case onboardingConnectEmpty
    case onboardingCompose
    case onboardingSchedule
    case onboardingReview
    case onboardingResult
    case onboardingResultSuccess
    case onboardingResultFailed

    init?(arguments: [String]) {
        guard let flag = arguments.firstIndex(of: "-postizFixtureScenario"),
              arguments.indices.contains(flag + 1),
              let scenario = Self(rawValue: arguments[flag + 1]) else {
            return nil
        }
        self = scenario
    }

    var isAuthenticated: Bool { self != .signedOut }
    var isComposer: Bool {
        switch self {
        case .composerBlank, .composerPrepared, .composerUploading, .composerResults,
             .onboardingCompose, .onboardingSchedule, .onboardingReview, .onboardingResult,
             .onboardingResultSuccess, .onboardingResultFailed: true
        default: false
        }
    }
}

@MainActor
final class AppModel: ObservableObject {
    private let logger = Logger(subsystem: "com.kittishane.post0", category: "authentication")
    let session: PostizSession
    let providerController = ProviderWebController()
    private(set) lazy var nativeAuthenticator = NativeAuthenticator(session: session)

    @Published private(set) var accounts: [ConnectedAccount] = []
    @Published private(set) var composer: ComposerViewModel?
    @Published private(set) var history: PublicationHistoryState = .idle
    @Published private(set) var authenticatedOwnerRevision = 0
    @Published private(set) var isLoading = false
    @Published private(set) var connectingProvider: Provider?
    @Published var providerFlow: ProviderWebFlow?
    @Published var errorMessage: String?

    private let publishing: PublishingClient
    private let videos: VideoStore
    private let oauth = OAuthSession()
    private let pendingPublications = PendingPublicationStore()
    private var sessionGeneration = 0
    private var sessionScope: String?
    var onboardingOwnerScope: String? { sessionScope }
    private var historyRefreshTask: Task<Void, Never>?
    private var historyRefreshID: UUID?
    private var historyRefreshGeneration: Int?
    private var historyRefreshOwner: String?

    init(configuration: SessionConfiguration) {
        session = PostizSession(configuration: configuration)
        publishing = PublishingClient(session: session)
        videos = VideoStore()
    }

    static func live() -> AppModel {
        do {
            return AppModel(configuration: try AppConfiguration.bundled().session)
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
            let model = AppModel(configuration: configuration)
            let accounts = [
                ConnectedAccount(id: try AccountID("fixture-instagram"), provider: .instagram,
                                 displayName: "Kodoku Tennis", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-tiktok"), provider: .tiktok,
                                 displayName: "Kodoku Tennis", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-youtube"), provider: .youtube,
                                 displayName: "Kodoku Tennis", availability: .ready)
            ]
            model.accounts = scenario == .onboardingConnectEmpty ? [] : accounts
            let now = Date(timeIntervalSince1970: 1_798_040_000)
            let window = PublicationWindow.recent(around: now)
            let snapshot = PublicationSnapshot(
                window: window,
                observedAt: now,
                rows: [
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
                ],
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
            if scenario.isComposer {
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
                    form.selectedAccountIDs = Set(accounts.map(\.id))
                }
                var publishState: PublishState?
                if let video, scenario == .composerUploading || scenario == .composerResults || scenario == .onboardingResult || scenario == .onboardingResultSuccess || scenario == .onboardingResultFailed {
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
                        if scenario == .onboardingResultFailed {
                            for account in accounts {
                                try state.apply(.failed(account.id, "The channel rejected this video.", .editDraft))
                            }
                        } else if scenario == .onboardingResultSuccess {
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
                    hasSubmitted: scenario == .composerResults || scenario == .onboardingResult || scenario == .onboardingResultSuccess || scenario == .onboardingResultFailed,
                    isPublishing: scenario == .composerUploading
                )
            } else {
                model.composer = ComposerViewModel(accounts: accounts)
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
        _ = try? await videos.cleanupAbandoned(keeping: [])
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
        providerFlow = .signIn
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
        if nativeAuthenticator.handleGoogleCallback(url) { return }
        do {
            try await receiveCallback(url)
        } catch {
            errorMessage = "The callback was not accepted. Try connecting again."
        }
    }

    func beginAccountConnection() {
        errorMessage = nil
        providerFlow = .connectAccounts
    }

    func beginProviderConnection(_ provider: Provider) {
        guard connectingProvider == nil else { return }
        connectingProvider = provider
        errorMessage = nil
        Task {
            defer { connectingProvider = nil }
            do {
                let url = try session.configuration.providerAuthorizationURL(for: provider)
                let (data, response) = try await session.send(URLRequest(url: url))
                guard response.statusCode == 200,
                      let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let address = object["url"] as? String,
                      let authorizationURL = URL(string: address),
                      authorizationURL.scheme == "https" else {
                    throw SessionError.invalidResponse
                }
                let callback = try await oauth.start(at: authorizationURL, callbackScheme: session.configuration.callbackScheme)
                try await receiveCallback(callback)
            } catch is CancellationError {
                return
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

    func receiveCallback(_ url: URL) async throws {
        guard try await session.receiveCallback(url) else { return }
        try await refreshAccounts()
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
        publishing.clearSessionData()
        pendingPublications.clear()
        sessionScope = nil
        accounts = []
        history = .idle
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
        let previous = composer?.video
        let imported = try await videos.importPickerItem(item)
        if let previous {
            _ = try? await videos.discard(previous)
        }
        return imported
    }

    func startNewPost() async {
        guard let video = composer?.resetForNewPost() else { return }
        _ = try? await videos.discard(video)
    }

    func publish(_ draft: DraftPost, update: @escaping @MainActor (PublishState) -> Void) async throws {
        let generation = sessionGeneration
        guard let ownerScope = sessionScope else { throw CancellationError() }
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
            let outcomes = await publishing.publish(draft: draft, media: media) { event in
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

    private func refreshAccounts() async throws {
        let requestedGeneration = sessionGeneration
        let refreshedScope = try await publishing.identityScope()
        guard requestedGeneration == sessionGeneration else { throw CancellationError() }
        if sessionScope != refreshedScope {
            sessionGeneration &+= 1
            authenticatedOwnerRevision &+= 1
            historyRefreshTask?.cancel()
            historyRefreshTask = nil
            historyRefreshID = nil
            pendingPublications.retain(ownerScope: refreshedScope)
            history = .idle
            accounts = []
            composer = nil
        }
        sessionScope = refreshedScope
        let generation = sessionGeneration
        Task { await self.refreshHistory() }
        let refreshed = try await publishing.accounts()
        guard isCurrentSession(generation, ownerScope: refreshedScope) else { throw CancellationError() }
        accounts = refreshed
        if let composer {
            composer.replaceAccounts(refreshed)
        } else {
            composer = ComposerViewModel(accounts: refreshed)
        }
        await reconcileSavedPublications()
    }

    func refreshPublicationStatuses() async {
        await refreshHistory()
        await reconcileSavedPublications()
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
