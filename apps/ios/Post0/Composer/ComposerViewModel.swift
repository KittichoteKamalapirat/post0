import Combine
import Foundation
import PhotosUI
import SwiftUI

@MainActor
final class ChannelOrderStore {
    private struct Order: Codable {
        let userId: String
        let organizationId: String
        let ids: [String]
    }

    private let session: Post0Session
    private var tail: Task<Void, Never>?
    private(set) var revision = 0

    init(session: Post0Session) { self.session = session }

    func load(scope: String) async throws -> [String] {
        await tail?.value
        try Task.checkCancellation()
        return try await request(scope: scope, ids: nil)
    }

    // Keep moves in order even if the composer closes before a save finishes.
    func save(scope: String, ids: [String], failed: @escaping @MainActor () -> Void) {
        revision += 1
        tail = Task { [previous = tail, expected = revision] in
            await previous?.value
            do { _ = try await request(scope: scope, ids: ids) }
            catch { if revision == expected { failed() } }
        }
    }

    private func request(scope: String, ids: [String]?) async throws -> [String] {
        let parts = scope.split(separator: "|")
        guard parts.count == 2 else { throw SessionError.staleSession }
        var request = URLRequest(url: session.configuration.apiURL(path: "integrations/channel-order"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        if let ids {
            request.httpMethod = "PUT"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(Order(userId: String(parts[0]), organizationId: String(parts[1]), ids: ids))
        }
        let (data, response) = try await session.send(request)
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        let order = try JSONDecoder().decode(Order.self, from: data)
        guard "\(order.userId)|\(order.organizationId)" == scope else { throw SessionError.staleSession }
        return order.ids
    }
}

@MainActor
final class ComposerViewModel: ObservableObject {
    typealias VideoImportAction = @MainActor (PhotosPickerItem) async throws -> LocalVideo
    typealias PhotoImportAction = @MainActor ([PhotosPickerItem]) async throws -> LocalVideo
    typealias PublishAction = @MainActor (
        DraftPost,
        @escaping @MainActor (PublishState) -> Void
    ) async throws -> Void

    @Published private(set) var accounts: [ConnectedAccount]

    private var initialForm: ComposerFormState
    private var initialMedia: LocalMedia?
    @Published var form: ComposerFormState
    @Published private(set) var selectionNotice: String?

    var hasUnsavedChanges: Bool {
        !hasSubmitted && (form != initialForm || video != initialMedia)
    }
    @Published private(set) var video: LocalVideo?
    @Published private(set) var publishState: PublishState?
    @Published private(set) var isImportingMedia = false
    @Published private(set) var isPublishing = false
    @Published private(set) var hasSubmitted = false
    @Published var scheduledFor: Date?
    var scheduleSelection: Date?
    @Published private(set) var mediaError: String?
    @Published private(set) var errorMessage: String?

    init(
        accounts: [ConnectedAccount],
        video: LocalVideo? = nil,
        form: ComposerFormState = .init(),
        publishState: PublishState? = nil,
        hasSubmitted: Bool = false,
        isPublishing: Bool = false
    ) {
        self.initialForm = form
        self.initialMedia = video
        self.accounts = accounts
        self.video = video
        self.form = form
        self.publishState = publishState
        self.hasSubmitted = hasSubmitted
        self.isPublishing = isPublishing
    }

    var creatorClient: PublishingClient?
    @Published private(set) var creators: [AccountID: TikTokCreatorInfoDTO] = [:]
    @Published private(set) var creatorLoadFailed = false

    var tikTokAccounts: [ConnectedAccount] {
        accounts.filter { $0.provider == .tiktok && form.isSelected($0) }
    }

    var directIDs: [AccountID] {
        form.tiktokInbox == true ? [] : tikTokAccounts.map(\.id)
    }

    // One settings panel serves all selected accounts. Offer only their common permissions.
    var audiences: [TikTokPrivacy] {
        guard let first = directIDs.first, let options = creators[first]?.privacyLevelOptions else { return [] }
        return options.compactMap(TikTokPrivacy.init(rawValue:)).filter { option in
            directIDs.allSatisfy { creators[$0]?.privacyLevelOptions.contains(option.rawValue) == true }
        }
    }

    var commentsAvailable: Bool { directIDs.allSatisfy { creators[$0]?.commentDisabled == false } }
    var duetAvailable: Bool { directIDs.allSatisfy { creators[$0]?.duetDisabled == false } }
    var stitchAvailable: Bool { directIDs.allSatisfy { creators[$0]?.stitchDisabled == false } }

    func refreshCreators() async {
        guard let creatorClient else { return }
        let ids = directIDs
        creatorLoadFailed = false
        creators = [:]
        do {
            var loaded: [AccountID: TikTokCreatorInfoDTO] = [:]
            for id in ids {
                let info = try await creatorClient.creatorInfo(for: id)
                guard info.nickname?.isEmpty == false else { throw PublishingError.invalidProviderSettings }
                loaded[id] = info
            }
            guard !Task.isCancelled, ids == directIDs, !ids.isEmpty else { return }
            creators = loaded
            if let privacy = form.tiktokPrivacy, !audiences.contains(privacy) { form.tiktokPrivacy = nil }
            if !commentsAvailable { form.tiktokAllowComments = false }
            if !duetAvailable { form.tiktokAllowDuet = false }
            if !stitchAvailable { form.tiktokAllowStitch = false }
        } catch {
            if !Task.isCancelled, ids == directIDs { creatorLoadFailed = true }
        }
    }

    var validationMessage: String? {
        if creatorClient != nil, !directIDs.isEmpty {
            if creatorLoadFailed { return "TikTok posting is unavailable. Try again later." }
            if directIDs.contains(where: { creators[$0] == nil }) { return "Checking TikTok permissions…" }
            if audiences.isEmpty { return "No shared TikTok audience. Choose fewer accounts." }
            if let video, !video.isPhoto {
                for id in directIDs {
                    guard let limit = creators[id]?.maximumVideoDurationSeconds else { return "Check your TikTok video permissions." }
                    if video.durationSeconds > Double(limit) {
                        return ComposerValidationIssue.videoTooLong(provider: .tiktok, maximumSeconds: limit).message
                    }
                }
            }
        }
        return form.validationIssue(video: video, accounts: accounts)?.message
    }

    var canPublish: Bool {
        validationMessage == nil && canEditMedia
    }

    var canEditMedia: Bool {
        !isImportingMedia && !isPublishing && !hasSubmitted
    }

    var canSaveDraft: Bool {
        canEditMedia && (video != nil || !form.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
    }

    func toggleGroup(_ group: ChannelGroup) {
        let members = group.members(in: accounts).filter { account in
            account.availability == .ready && (video.map { ComposerFormState.mediaIssue($0, for: account.provider) == nil } ?? true)
        }
        let adding = !members.allSatisfy(form.isSelected)
        if adding && form.selectedAccountIDs.union(members.map(\.id)).count > 10 {
            selectionNotice = ComposerValidationIssue.tooManyAccounts.message
            return
        }
        for account in members where adding != form.isSelected(account) {
            select(account, selected: adding)
        }
        if members.count != group.ids.count {
            selectionNotice = "Only \(members.count) of \(group.ids.count) channels are available for this post on iPhone."
        }
    }

    func select(_ account: ConnectedAccount, selected: Bool) {
        selectionNotice = nil
        if selected {
            guard account.availability == .ready else { return }
            if let video, ComposerFormState.mediaIssue(video, for: account.provider) != nil { return }
            guard form.selectedAccountIDs.count < 10 || form.isSelected(account) else {
                selectionNotice = ComposerValidationIssue.tooManyAccounts.message
                return
            }
        }
        if account.provider == .tiktok && selected != form.isSelected(account) {
            form.tiktokPrivacy = nil
            form.tiktokAllowComments = false
            form.tiktokAllowDuet = false
            form.tiktokAllowStitch = false
        }
        form.setSelected(selected, account: account)
    }

    var selectedYouTubeTitle: String? {
        form.youtubeTitle(accounts: accounts)
    }

    var orderStore: ChannelOrderStore?
    @Published var channelOrderScope: String? {
        didSet {
            channelOrder = channelOrderScope.flatMap { UserDefaults.standard.stringArray(forKey: "channelOrder." + $0) } ?? []
        }
    }
    @Published private var channelOrder: [String] = []

    func refreshChannelOrder() async {
        guard let scope = channelOrderScope, let orderStore else { return }
        let revision = orderStore.revision
        guard let ids = try? await orderStore.load(scope: scope), !ids.isEmpty,
              !Task.isCancelled, scope == channelOrderScope, revision == orderStore.revision else { return }
        channelOrder = ids
        UserDefaults.standard.set(ids, forKey: "channelOrder." + scope)
    }

    func moveChannel(_ id: AccountID, to target: AccountID) {
        var ids = displayAccounts.map(\.id)
        guard id != target, let from = ids.firstIndex(of: id), let to = ids.firstIndex(of: target) else { return }
        ids.insert(ids.remove(at: from), at: to)
        channelOrder = ids.map(\.rawValue)
        if let channelOrderScope {
            UserDefaults.standard.set(channelOrder, forKey: "channelOrder." + channelOrderScope)
            orderStore?.save(scope: channelOrderScope, ids: channelOrder) { [weak self] in
                guard self?.channelOrderScope == channelOrderScope else { return }
                self?.errorMessage = "Channel order was saved on this device only. Reorder again to sync."
            }
        }
    }

    var displayAccounts: [ConnectedAccount] {
        let providerOrder = Dictionary(uniqueKeysWithValues: Provider.allCases.enumerated().map { ($0.element, $0.offset) })
        return accounts.sorted { lhs, rhs in
            let left = channelOrder.firstIndex(of: lhs.id.rawValue) ?? Int.max
            let right = channelOrder.firstIndex(of: rhs.id.rawValue) ?? Int.max
            if left != right { return left < right }
            let nameOrder = lhs.displayName.localizedStandardCompare(rhs.displayName)
            if nameOrder != .orderedSame { return nameOrder == .orderedAscending }
            let lhsProvider = providerOrder[lhs.provider] ?? .max
            let rhsProvider = providerOrder[rhs.provider] ?? .max
            if lhsProvider != rhsProvider { return lhsProvider < rhsProvider }
            return lhs.id.rawValue < rhs.id.rawValue
        }
    }

    func replaceAccounts(_ accounts: [ConnectedAccount]) {
        self.accounts = accounts
        selectionNotice = nil
        let available = Set(accounts.map(\.id))
        form.selectedAccountIDs.formIntersection(available)
    }

    func applyRecoveredStatus(_ status: DestinationState, account: AccountID, postID: PostID) {
        guard var current = publishState, current.tracks(postID, for: account) else { return }
        switch status {
        case .published:
            try? current.apply(.published(account))
        case .failed(_, let reason, let recovery):
            try? current.apply(.failed(account, reason, recovery))
        default:
            return
        }
        publishState = current
    }

    func importMedia(_ action: @MainActor () async throws -> LocalVideo) async {
        guard !isImportingMedia, !isPublishing else { return }
        isImportingMedia = true
        errorMessage = nil
        mediaError = nil
        defer { isImportingMedia = false }
        do {
            let imported = try await action()
            selectionNotice = nil
            if imported.isPhoto {
                if form.hasSelectedAccount(for: .youtube, accounts: accounts) {
                    selectionNotice = "YouTube was deselected because it requires a video."
                }
                form.selectedAccountIDs.subtract(accounts.filter { $0.provider == .youtube }.map(\.id))
            }
            form.coverMilliseconds = nil
            video = imported
        } catch is CancellationError {
            return
        } catch {
            if hasSubmitted {
                errorMessage = error.localizedDescription
            } else {
                mediaError = error.localizedDescription
            }
        }
    }

    func movePhoto(_ url: URL, to position: Int) {
        guard let video, video.isPhoto, canEditMedia,
              let source = video.fileURLs.firstIndex(of: url),
              video.fileURLs.indices.contains(position) else { return }
        var urls = video.fileURLs
        urls.remove(at: source)
        urls.insert(url, at: position)
        updatePhotos(urls, in: video)
    }

    func removeMedia(_ url: URL, discard: @MainActor (LocalVideo) async -> Void) async {
        guard let video, canEditMedia, video.fileURLs.contains(url) else { return }
        if video.fileURLs.count == 1 {
            mediaError = nil
            form.coverMilliseconds = nil
            self.video = nil
            errorMessage = nil
            await discard(video)
        } else {
            updatePhotos(video.fileURLs.filter { $0 != url }, in: video)
        }
    }

    private func updatePhotos(_ urls: [URL], in album: LocalVideo) {
        do {
            video = try album.replacingPhotoURLs(urls)
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func publish(using action: PublishAction) async {
        guard canEditMedia else { return }
        let draft: DraftPost
        do {
            let composed = try form.makeDraft(video: video, accounts: accounts)
            draft = try DraftPost(video: composed.video, text: composed.text,
                                  destinations: composed.destinations, scheduledFor: scheduledFor,
                                  coverMilliseconds: composed.coverMilliseconds)
        } catch let issue as ComposerValidationIssue {
            errorMessage = issue.message
            return
        } catch {
            errorMessage = error.localizedDescription
            return
        }

        hasSubmitted = true
        isPublishing = true
        errorMessage = nil
        defer { isPublishing = false }
        do {
            try await action(draft) { [weak self] state in
                self?.publishState = state
            }
        } catch PublishingError.subscriptionRequired {
            hasSubmitted = false
            publishState = nil
        } catch is CancellationError {
            return
        } catch {
            hasSubmitted = false
            errorMessage = error.localizedDescription
        }
    }

    func resetForNewPost() -> LocalVideo? {
        guard !isPublishing else { return nil }
        let previous = video
        mediaError = nil
        video = nil
        form = ComposerFormState()
        initialForm = form
        initialMedia = nil
        selectionNotice = nil
        scheduledFor = nil
        scheduleSelection = nil
        publishState = nil
        errorMessage = nil
        hasSubmitted = false
        return previous
    }

    func prepareRetry() {
        guard !isPublishing else { return }
        hasSubmitted = false
        publishState = nil
        errorMessage = nil
    }
}
