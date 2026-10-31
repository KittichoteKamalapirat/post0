import Combine
import Foundation
import PhotosUI
import SwiftUI

@MainActor
final class ComposerViewModel: ObservableObject {
    typealias VideoImportAction = @MainActor (PhotosPickerItem) async throws -> LocalVideo
    typealias PublishAction = @MainActor (
        DraftPost,
        @escaping @MainActor (PublishState) -> Void
    ) async throws -> Void

    @Published private(set) var accounts: [ConnectedAccount]

    @Published var form: ComposerFormState
    @Published private(set) var video: LocalVideo?
    @Published private(set) var publishState: PublishState?
    @Published private(set) var isImportingVideo = false
    @Published private(set) var isPublishing = false
    @Published private(set) var hasSubmitted = false
    @Published var scheduledFor: Date?
    @Published private(set) var errorMessage: String?

    init(
        accounts: [ConnectedAccount],
        video: LocalVideo? = nil,
        form: ComposerFormState = .init(),
        publishState: PublishState? = nil,
        hasSubmitted: Bool = false,
        isPublishing: Bool = false
    ) {
        self.accounts = accounts
        self.video = video
        self.form = form
        self.publishState = publishState
        self.hasSubmitted = hasSubmitted
        self.isPublishing = isPublishing
    }

    var validationMessage: String? {
        form.validationIssue(video: video, accounts: accounts)?.message
    }

    var canPublish: Bool {
        validationMessage == nil && !isImportingVideo && !isPublishing && !hasSubmitted
    }

    var selectedYouTubeTitle: String? {
        form.youtubeTitle(accounts: accounts)
    }

    var displayAccounts: [ConnectedAccount] {
        let providerOrder = Dictionary(uniqueKeysWithValues: Provider.allCases.enumerated().map { ($0.element, $0.offset) })
        return accounts.sorted { lhs, rhs in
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

    func importVideo(_ item: PhotosPickerItem, using action: VideoImportAction) async {
        guard !isImportingVideo, !isPublishing else { return }
        isImportingVideo = true
        errorMessage = nil
        defer { isImportingVideo = false }
        do {
            video = try await action(item)
        } catch is CancellationError {
            return
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func publish(using action: PublishAction) async {
        guard !isPublishing else { return }
        let draft: DraftPost
        do {
            let composed = try form.makeDraft(video: video, accounts: accounts)
            draft = try DraftPost(video: composed.video, text: composed.text,
                                  destinations: composed.destinations, scheduledFor: scheduledFor)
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
        video = nil
        form = ComposerFormState()
        scheduledFor = nil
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
