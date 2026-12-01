import Combine
import Foundation
import PhotosUI
import SwiftUI

enum TikTokCapabilityLoadState: Equatable {
    case idle
    case loading
    case loaded(TikTokCapabilities)
    case failed
}

enum PinterestBoardLoadState: Equatable {
    case idle
    case loading
    case loaded([PinterestBoard])
    case failed
}

enum ChannelReadiness: Equatable {
    case ready
    case loading
    case needsInput(String)
}

enum TikTokVideoCompatibility: Equatable {
    case videoRequired
    case loading(durationSeconds: Int)
    case unavailable(durationSeconds: Int)
    case ready(durationSeconds: Int, maximumSeconds: Int)
    case overLimit(durationSeconds: Int, maximumSeconds: Int)

    var summary: String {
        switch self {
        case .videoRequired: "Choose a video to check TikTok's limit."
        case .loading(let duration): "\(duration) sec · Checking TikTok limit"
        case .unavailable(let duration): "\(duration) sec · TikTok limit unavailable"
        case .ready(let duration, let maximum): "\(duration) sec · TikTok limit \(maximum) sec · Ready"
        case .overLimit(let duration, let maximum): "\(duration) sec · TikTok limit \(maximum) sec · Too long"
        }
    }
}

@MainActor
final class ComposerViewModel: ObservableObject {
    typealias VideoImportAction = @MainActor (PhotosPickerItem) async throws -> LocalVideo
    typealias PublishAction = @MainActor (
        DraftPost,
        @escaping @MainActor (PublishState) -> Void
    ) async throws -> Void
    typealias TikTokCapabilitiesAction = @MainActor (AccountID) async throws -> TikTokCapabilities
    typealias PinterestBoardsAction = @MainActor (AccountID) async throws -> [PinterestBoard]

    @Published private(set) var accounts: [ConnectedAccount]

    @Published var form: ComposerFormState
    @Published private(set) var video: LocalVideo?
    @Published private(set) var publishState: PublishState?
    @Published private(set) var isImportingVideo = false
    @Published private(set) var isPublishing = false
    @Published private(set) var hasSubmitted = false
    @Published private(set) var errorMessage: String?
    @Published private(set) var tiktokCapabilityStates: [AccountID: TikTokCapabilityLoadState] = [:]
    @Published private(set) var pinterestBoardStates: [AccountID: PinterestBoardLoadState] = [:]

    private var tiktokCapabilityGenerations: [AccountID: Int] = [:]

    init(
        accounts: [ConnectedAccount],
        video: LocalVideo? = nil,
        form: ComposerFormState = .init(),
        publishState: PublishState? = nil
    ) {
        self.accounts = accounts
        self.video = video
        self.form = form
        self.publishState = publishState
    }

    var validationMessage: String? {
        if let issue = form.validationIssue(video: video, accounts: accounts) {
            return issue.message
        }
        guard let video else { return nil }
        for account in selectedTikTokAccounts {
            guard case .loaded(let capabilities) = tiktokCapabilityStates[account.id],
                  let settings = try? form.tiktokConfiguration(for: account.id),
                  let violation = TikTokPublishingRequirements.violation(
                      settings: settings,
                      capabilities: capabilities,
                      videoDurationSeconds: video.durationSeconds
                  ) else {
                continue
            }
            if violation == .videoTooLong {
                return ComposerValidationIssue.videoTooLong(
                    provider: .tiktok,
                    maximumSeconds: capabilities.maximumVideoDurationSeconds
                ).message
            }
            return PublishingError.invalidProviderSettings.localizedDescription
        }
        return nil
    }

    var canPublish: Bool {
        validationMessage == nil && selectedTikTokAccounts.allSatisfy {
            if case .loaded = tiktokCapabilityStates[$0.id] { return true }
            return false
        } && !isImportingVideo && !isPublishing && !hasSubmitted
    }

    var selectedAccounts: [ConnectedAccount] {
        accounts.filter { form.selectedAccountIDs.contains($0.id) }
    }

    /// The format each platform turns the video into. Only the label; nothing to choose on iOS.
    func formatLabel(for provider: Provider) -> String? {
        guard let video else { return nil }
        switch provider {
        case .instagram:
            return "Reel"
        case .tiktok:
            return "Video"
        case .youtube:
            let isShort = video.pixelHeight > video.pixelWidth && video.durationSeconds <= 180
            return isShort ? "Short" : "Video"
        case .facebook, .threads, .linkedin, .x:
            return "Video"
        case .pinterest:
            return "Video Pin"
        }
    }

    /// What this channel will publish, in the person's words: where the caption goes and the key setting.
    func channelSummary(for account: ConnectedAccount) -> String {
        switch account.provider {
        case .instagram:
            return "Your caption is the Instagram caption"
        case .tiktok:
            let privacy = form.tiktokSettings(for: account.id).privacy?.composerLabel ?? "Audience not chosen"
            return "Your caption is the TikTok caption · \(privacy)"
        case .youtube:
            let title = form.youtubeTitle.map { "Title \u{201C}\($0.rawValue)\u{201D}" } ?? "No title yet"
            return "\(title) · Your caption is the description · \(form.youtubeVisibility.composerLabel)"
        case .facebook:
            let title = ComposerFormState.trimmed(form.facebookTitle).map { " · Title \u{201C}\($0)\u{201D}" } ?? ""
            return "Your caption is the video description\(title)"
        case .threads:
            return "Your caption is the Threads post"
        case .linkedin:
            return "Your caption is the LinkedIn post"
        case .x:
            return "Your caption is the post · \(form.xReplyAudience.composerLabel) can reply"
        case .pinterest:
            let board = form.pinterestBoardByAccount[account.id].map { " · Board: \($0.name)" } ?? ""
            return "Your caption is the Pin description\(board)"
        }
    }

    func channelReadiness(for account: ConnectedAccount) -> ChannelReadiness {
        if form.text.utf16.count > account.provider.maximumPostTextLength {
            return .needsInput("Caption over \(account.provider.maximumPostTextLength)")
        }
        switch account.provider {
        case .instagram:
            if let video, video.durationSeconds > 180 { return .needsInput("Video over 3 min") }
            return .ready
        case .youtube:
            return form.youtubeTitle == nil ? .needsInput("Add a title") : .ready
        case .tiktok:
            switch tiktokCapabilityState(for: account.id) {
            case .idle, .loading:
                return .loading
            case .failed:
                return .needsInput("Settings didn\u{2019}t load")
            case .loaded:
                break
            }
            if case .overLimit = videoCompatibility(for: account.id) { return .needsInput("Video too long") }
            let settings = form.tiktokSettings(for: account.id)
            guard let privacy = settings.privacy else { return .needsInput("Choose who can view") }
            if settings.discloseCommercialContent && !settings.yourBrand && !settings.brandedContent {
                return .needsInput("Choose a brand option")
            }
            if settings.brandedContent && privacy == .selfOnly {
                return .needsInput("Change the audience")
            }
            return .ready
        case .facebook:
            return form.facebookTitle.utf16.count > ComposerFormState.facebookTitleMaximum
                ? .needsInput("Title too long") : .ready
        case .threads, .linkedin, .x:
            return .ready
        case .pinterest:
            if form.pinterestBoardByAccount[account.id] != nil {
                return form.pinterestTitle.utf16.count > ComposerFormState.pinterestTitleMaximum
                    ? .needsInput("Title too long") : .ready
            }
            switch pinterestBoardState(for: account.id) {
            case .idle, .loading: return .loading
            case .failed: return .needsInput("Boards didn\u{2019}t load")
            case .loaded(let boards): return .needsInput(boards.isEmpty ? "No boards yet" : "Choose a board")
            }
        }
    }

    var selectedPinterestAccounts: [ConnectedAccount] {
        selectedAccounts.filter { $0.provider == .pinterest }
    }

    func pinterestBoardState(for accountID: AccountID) -> PinterestBoardLoadState {
        pinterestBoardStates[accountID] ?? .idle
    }

    func loadSelectedPinterestBoards(using action: PinterestBoardsAction) async {
        for account in selectedPinterestAccounts {
            await loadPinterestBoards(for: account.id, using: action)
        }
    }

    func loadPinterestBoards(for accountID: AccountID, force: Bool = false, using action: PinterestBoardsAction) async {
        if !force, case .loaded = pinterestBoardStates[accountID] { return }
        pinterestBoardStates[accountID] = .loading
        do {
            let boards = try await action(accountID)
            guard form.selectedAccountIDs.contains(accountID) else { return }
            pinterestBoardStates[accountID] = .loaded(boards)
            if boards.count == 1, form.pinterestBoardByAccount[accountID] == nil {
                form.pinterestBoardByAccount[accountID] = boards[0]
            }
        } catch is CancellationError {
            return
        } catch {
            pinterestBoardStates[accountID] = .failed
        }
    }

    func accounts(for provider: Provider) -> [ConnectedAccount] {
        accounts.filter { $0.provider == provider }
    }

    var selectedTikTokAccounts: [ConnectedAccount] {
        accounts.filter { $0.provider == .tiktok && form.selectedAccountIDs.contains($0.id) }
    }

    func tiktokCapabilityState(for accountID: AccountID) -> TikTokCapabilityLoadState {
        tiktokCapabilityStates[accountID] ?? .idle
    }

    func videoCompatibility(for accountID: AccountID) -> TikTokVideoCompatibility {
        guard let video else { return .videoRequired }
        let duration = Int(video.durationSeconds.rounded(.up))
        switch tiktokCapabilityState(for: accountID) {
        case .idle, .loading:
            return .loading(durationSeconds: duration)
        case .failed:
            return .unavailable(durationSeconds: duration)
        case .loaded(let capabilities):
            let maximum = capabilities.maximumVideoDurationSeconds
            return video.durationSeconds <= Double(maximum)
                ? .ready(durationSeconds: duration, maximumSeconds: maximum)
                : .overLimit(durationSeconds: duration, maximumSeconds: maximum)
        }
    }

    func setSelected(_ selected: Bool, account: ConnectedAccount) {
        form.setSelected(selected, account: account)
        if account.provider == .pinterest, !selected {
            pinterestBoardStates.removeValue(forKey: account.id)
        }
        guard account.provider == .tiktok, !selected else { return }
        tiktokCapabilityGenerations[account.id, default: 0] += 1
        tiktokCapabilityStates.removeValue(forKey: account.id)
    }

    func loadSelectedTikTokCapabilities(using action: TikTokCapabilitiesAction) async {
        for account in selectedTikTokAccounts {
            await loadTikTokCapabilities(for: account.id, using: action)
        }
    }

    func loadTikTokCapabilities(
        for accountID: AccountID,
        force: Bool = false,
        using action: TikTokCapabilitiesAction
    ) async {
        guard selectedTikTokAccounts.contains(where: { $0.id == accountID }) else { return }
        if !force, case .loaded = tiktokCapabilityStates[accountID] { return }
        let generation = (tiktokCapabilityGenerations[accountID] ?? 0) + 1
        tiktokCapabilityGenerations[accountID] = generation
        tiktokCapabilityStates[accountID] = .loading
        do {
            let capabilities = try await action(accountID)
            guard tiktokCapabilityGenerations[accountID] == generation,
                  selectedTikTokAccounts.contains(where: { $0.id == accountID }) else { return }
            reconcileTikTokSettings(for: accountID, capabilities: capabilities)
            tiktokCapabilityStates[accountID] = .loaded(capabilities)
        } catch is CancellationError {
            return
        } catch {
            guard tiktokCapabilityGenerations[accountID] == generation else { return }
            tiktokCapabilityStates[accountID] = .failed
        }
    }

    func retryTikTokCapabilities(for accountID: AccountID, using action: TikTokCapabilitiesAction) async {
        await loadTikTokCapabilities(for: accountID, force: true, using: action)
    }

    func replaceAccounts(_ accounts: [ConnectedAccount]) {
        self.accounts = accounts
        let available = Set(accounts.map(\.id))
        form.selectedAccountIDs.formIntersection(available)
        form.tiktokSettingsByAccount = form.tiktokSettingsByAccount.filter { available.contains($0.key) }
        tiktokCapabilityStates = tiktokCapabilityStates.filter { available.contains($0.key) }
        form.pinterestBoardByAccount = form.pinterestBoardByAccount.filter { available.contains($0.key) }
        pinterestBoardStates = pinterestBoardStates.filter { available.contains($0.key) }
        for accountID in Array(tiktokCapabilityGenerations.keys) where !available.contains(accountID) {
            tiktokCapabilityGenerations[accountID, default: 0] += 1
        }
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
            draft = try form.makeDraft(video: video, accounts: accounts)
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
        tiktokCapabilityStates = [:]
        tiktokCapabilityGenerations = [:]
        pinterestBoardStates = [:]
        publishState = nil
        errorMessage = nil
        hasSubmitted = false
        return previous
    }

    private func reconcileTikTokSettings(for accountID: AccountID, capabilities: TikTokCapabilities) {
        var settings = form.tiktokSettings(for: accountID)
        if let privacy = settings.privacy, !capabilities.privacyOptions.contains(privacy) {
            settings.privacy = nil
        }
        if !capabilities.commentsAllowed { settings.allowComments = false }
        if !capabilities.duetAllowed { settings.allowDuet = false }
        if !capabilities.stitchAllowed { settings.allowStitch = false }
        form.setTikTokSettings(settings, for: accountID)
    }
}
