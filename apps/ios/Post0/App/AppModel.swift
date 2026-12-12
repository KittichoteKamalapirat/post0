import AuthenticationServices
import Combine
import Foundation
import OSLog
import PhotosUI
import SwiftUI

@MainActor
final class AppModel: ObservableObject {
    private let logger = Logger(subsystem: "com.kittishane.post0", category: "authentication")
    let session: Post0Session
    let providerController = ProviderWebController()
    private(set) lazy var nativeAuthenticator = NativeAuthenticator(session: session)

    @Published private(set) var accounts: [ConnectedAccount] = []
    @Published private(set) var signedInUser: SignedInUser?
    @Published private(set) var composer: ComposerViewModel?
    @Published private(set) var recoveredStatuses: [String] = []
    @Published private(set) var hasPendingPublications = false
    @Published private(set) var history: PublicationHistoryState = .idle
    @Published private(set) var isLoading = false
    @Published var providerFlow: ProviderWebFlow?
    @Published var errorMessage: String?

    private let publishing: PublishingClient
    private let videos: VideoStore
    private let oauth = OAuthSession()
    private let pendingPublications = PendingPublicationStore()
    private var sessionGeneration = 0
    private var sessionScope: String?
    private var fixtureTikTokCapabilities: [AccountID: TikTokCapabilities] = [:]
    private var fixturePinterestBoards: [AccountID: [PinterestBoard]] = [:]
    private var historyRefreshTask: Task<Void, Never>?
    private var historyRefreshID: UUID?

    init(configuration: SessionConfiguration) {
        session = Post0Session(configuration: configuration)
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

    static func fixture() -> AppModel {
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
                                 displayName: "Studio Instagram", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-tiktok"), provider: .tiktok,
                                 displayName: "Studio TikTok", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-youtube"), provider: .youtube,
                                 displayName: "Studio YouTube", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-x"), provider: .x,
                                 displayName: "Studio X", availability: .ready),
                ConnectedAccount(id: try AccountID("fixture-pinterest"), provider: .pinterest,
                                 displayName: "Studio Pinterest", availability: .ready)
            ]
            model.accounts = accounts
            model.signedInUser = SignedInUser(scope: "fixture-user|fixture-org", name: "Studio Owner", email: "studio@example.com")
            var form = ComposerFormState()
            form.setSelected(true, account: accounts[1])
            model.composer = ComposerViewModel(accounts: accounts, form: form)
            model.fixturePinterestBoards[try AccountID("fixture-pinterest")] = [
                try PinterestBoard(id: "1001", name: "Recipes"),
                try PinterestBoard(id: "1002", name: "Behind the scenes")
            ]
            model.fixtureTikTokCapabilities[try AccountID("fixture-tiktok")] = TikTokCapabilities(
                creatorNickname: "Test creator",
                creatorUsername: "test.creator",
                privacyOptions: [.followerOfCreator, .mutualFollowFriends, .selfOnly],
                commentsAllowed: true,
                duetAllowed: false,
                stitchAllowed: false,
                maximumVideoDurationSeconds: 3_600
            )
            let now = Date()
            model.history = .loaded(PublicationSnapshot(
                window: PublicationWindow.recent(around: now),
                observedAt: now,
                rows: [
                    PublicationRow(id: try PostID("fixture-processing"),
                                   channel: PublicationChannel(id: accounts[1].id, name: "Studio TikTok", platform: .supported(.tiktok), picture: nil),
                                   preview: "Match point in slow motion", publishTime: now.addingTimeInterval(-900),
                                   status: .processing, isRecurring: false),
                    PublicationRow(id: try PostID("fixture-published"),
                                   channel: PublicationChannel(id: accounts[0].id, name: "Studio Instagram", platform: .supported(.instagram), picture: nil),
                                   preview: "A quiet morning on court", publishTime: now.addingTimeInterval(-3_600),
                                   status: .published, isRecurring: false),
                    PublicationRow(id: try PostID("fixture-failed"),
                                   channel: PublicationChannel(id: accounts[1].id, name: "Studio TikTok", platform: .supported(.tiktok), picture: nil),
                                   preview: "Weekend highlights", publishTime: now.addingTimeInterval(-7_200),
                                   status: .failed, isRecurring: false, failureCode: "tiktok_privacy_mismatch")
                ],
                omittedInvalidRowCount: 0
            ))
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
        hasPendingPublications = false
        sessionScope = nil
        signedInUser = nil
        accounts = []
        history = .idle
        recoveredStatuses = []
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

    func pinterestBoards(for accountID: AccountID) async throws -> [PinterestBoard] {
        if let boards = fixturePinterestBoards[accountID] {
            return boards
        }
        let generation = sessionGeneration
        let boards = try await publishing.pinterestBoards(for: accountID)
        try ensureCurrentSession(generation)
        return boards
    }

    func tiktokCapabilities(for accountID: AccountID) async throws -> TikTokCapabilities {
        if let capabilities = fixtureTikTokCapabilities[accountID] {
            return capabilities
        }
        let generation = sessionGeneration
        let capabilities = try await publishing.tiktokCapabilities(for: accountID)
        try ensureCurrentSession(generation)
        return capabilities
    }

    func startNewPost() async {
        guard let video = composer?.resetForNewPost() else { return }
        _ = try? await videos.discard(video)
    }

    func publish(_ draft: DraftPost, update: @escaping @MainActor (PublishState) -> Void) async throws {
        let generation = sessionGeneration
        try await publishing.validateProviderRequirements(for: draft)
        try ensureCurrentSession(generation)
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        update(state)
        let lease = try await videos.acquireLease(for: draft.video)
        do {
            let media = try await publishing.upload(video: draft.video) { progress in
                guard generation == self.sessionGeneration else { return }
                guard (try? state.apply(.uploadProgress(progress))) != nil else { return }
                update(state)
            }
            try ensureCurrentSession(generation)
            try state.apply(.uploadCompleted)
            update(state)
            let outcomes = await publishing.publish(draft: draft, media: media) { event in
                guard generation == self.sessionGeneration else { return }
                guard (try? state.apply(event)) != nil else { return }
                if case .accepted(let accountID, let postID) = event,
                   let ownerScope = self.sessionScope,
                   let destination = draft.destinations.first(where: { $0.account.id == accountID }) {
                    self.pendingPublications.save(PendingPublication(
                        ownerScope: ownerScope,
                        accountID: accountID.rawValue,
                        postID: postID.rawValue,
                        provider: destination.account.provider.rawValue,
                        accountName: destination.account.displayName,
                        submittedAt: Date()
                    ))
                    self.hasPendingPublications = true
                }
                update(state)
            }
            try ensureCurrentSession(generation)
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
                try ensureCurrentSession(generation)
                for (account, status) in statuses {
                    switch status {
                    case .processing:
                        try? state.apply(.processing(account))
                    case .published:
                        try? state.apply(.published(account))
                        if let postID = pending.removeValue(forKey: account) {
                            pendingPublications.remove(postID: postID.rawValue)
                            hasPendingPublications = !pendingPublications.load().isEmpty
                        }
                    case .failed(_, let reason, let recovery):
                        try? state.apply(.failed(account, reason, recovery))
                        if let postID = pending.removeValue(forKey: account) {
                            pendingPublications.remove(postID: postID.rawValue)
                            hasPendingPublications = !pendingPublications.load().isEmpty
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
        let user = try await publishing.signedInUser()
        let refreshedScope = user.scope
        if sessionScope != refreshedScope {
            historyRefreshTask?.cancel()
            historyRefreshTask = nil
            historyRefreshID = nil
            history = .idle
            pendingPublications.retain(ownerScope: refreshedScope)
            recoveredStatuses = []
        }
        sessionScope = refreshedScope
        signedInUser = user
        let refreshed = try await publishing.accounts()
        accounts = refreshed
        if let composer {
            composer.replaceAccounts(refreshed)
        } else {
            composer = ComposerViewModel(accounts: refreshed)
        }
        await reconcileSavedPublications()
        Task { await self.refreshHistory() }
    }

    func refreshChannels() async {
        do {
            try await refreshAccounts()
        } catch {
            errorMessage = "Connected accounts could not be refreshed."
        }
    }

    func refreshPublicationStatuses() async {
        await refreshHistory()
        await reconcileSavedPublications()
    }

    func refreshHistory() async {
        guard let ownerScope = sessionScope else { return }
        let generation = sessionGeneration
        if let historyRefreshTask {
            await historyRefreshTask.value
            return
        }
        let previous = history.snapshot
        history = .loading(previous: previous)
        let refreshID = UUID()
        historyRefreshID = refreshID
        let window = PublicationWindow.recent(around: Date())
        let task = Task { [weak self] in
            guard let self else { return }
            do {
                let snapshot = try await self.publishing.history(in: window)
                try Task.checkCancellation()
                guard self.sessionGeneration == generation, self.sessionScope == ownerScope,
                      self.historyRefreshID == refreshID else { return }
                self.history = .loaded(snapshot)
            } catch is CancellationError {
                guard self.sessionGeneration == generation, self.sessionScope == ownerScope,
                      self.historyRefreshID == refreshID else { return }
                self.history = previous.map(PublicationHistoryState.loaded) ?? .idle
            } catch {
                guard self.sessionGeneration == generation, self.sessionScope == ownerScope,
                      self.historyRefreshID == refreshID else { return }
                self.history = .failed(previous: previous)
            }
            guard self.sessionGeneration == generation, self.sessionScope == ownerScope,
                  self.historyRefreshID == refreshID else { return }
            self.historyRefreshTask = nil
            self.historyRefreshID = nil
        }
        historyRefreshTask = task
        await task.value
    }

    private func reconcileSavedPublications() async {
        let generation = sessionGeneration
        guard let ownerScope = sessionScope else { return }
        let saved = pendingPublications.load().filter { $0.ownerScope == ownerScope }
        var resolvedPostIDs = Set<String>()
        var messages: [String] = []
        for publication in saved {
            guard let account = accounts.first(where: {
                $0.id.rawValue == publication.accountID && $0.provider.rawValue == publication.provider
            }),
            let accountID = try? AccountID(publication.accountID),
            let postID = try? PostID(publication.postID) else {
                messages.append("\(publication.accountName) status is unavailable. Reconnect the account to refresh it.")
                continue
            }
            do {
                let statuses = try await publishing.statuses(
                    for: [accountID: postID],
                    around: publication.submittedAt
                )
                switch statuses[accountID] {
                case .published:
                    messages.append("\(account.provider.displayName) · \(account.displayName) published")
                    resolvedPostIDs.insert(publication.postID)
                    composer?.applyRecoveredStatus(.published(postID), account: accountID, postID: postID)
                case .failed(_, let reason, _):
                    messages.append("\(account.provider.displayName) · \(account.displayName): \(reason)")
                    resolvedPostIDs.insert(publication.postID)
                    let failed = DestinationState.failed(postID: postID, reason: reason, recovery: .inspectStatus)
                    composer?.applyRecoveredStatus(failed, account: accountID, postID: postID)
                case .processing:
                    messages.append("\(account.provider.displayName) · \(account.displayName) is still processing")
                default: break
                }
            } catch {}
        }
        guard generation == sessionGeneration else { return }
        let latest = pendingPublications.load().filter {
            $0.ownerScope == ownerScope && !resolvedPostIDs.contains($0.postID)
        }
        pendingPublications.replace(latest)
        hasPendingPublications = !latest.isEmpty
        recoveredStatuses = messages
    }

    private func ensureCurrentSession(_ generation: Int) throws {
        guard generation == sessionGeneration else { throw CancellationError() }
    }
}
