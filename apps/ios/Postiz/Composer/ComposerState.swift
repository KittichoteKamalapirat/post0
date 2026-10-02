import Foundation

enum ComposerValidationIssue: Error, Equatable {
    case videoRequired
    case textRequired
    case destinationsRequired
    case unavailableDestination
    case youtubeTitleInvalid
    case postTextTooLong(provider: Provider, maximum: Int)
    case videoTooLong(provider: Provider, maximumSeconds: Int)
    case tiktokCommercialIdentityRequired
    case tiktokBrandedContentCannotBePrivate

    var message: String {
        switch self {
        case .videoRequired:
            "Choose an MP4 video."
        case .textRequired:
            "Add text for your post."
        case .destinationsRequired:
            "Choose at least one connected account."
        case .unavailableDestination:
            "Reconnect unavailable accounts before publishing."
        case .youtubeTitleInvalid:
            "The first nonempty line must be a YouTube title of 2 to 100 characters."
        case .postTextTooLong(let provider, let maximum):
            "\(provider.displayName) allows up to \(maximum) characters."
        case .videoTooLong(let provider, let maximumSeconds):
            "\(provider.displayName) videos can be up to \(maximumSeconds) seconds."
        case .tiktokCommercialIdentityRequired:
            "Choose Your brand, Branded content, or both for commercial content."
        case .tiktokBrandedContentCannotBePrivate:
            "TikTok branded content cannot use Self only visibility."
        }
    }
}

struct ComposerFormState: Equatable {
    var text = ""
    var selectedAccountIDs: Set<AccountID> = []
    var tiktokPrivacy: TikTokPrivacy = .selfOnly
    var tiktokAllowComments = true
    var tiktokAllowDuet = true
    var tiktokAllowStitch = true
    var tiktokDiscloseCommercialContent = false
    var tiktokYourBrand = false
    var tiktokBrandedContent = false
    var tiktokAIGenerated = false
    var youtubeVisibility: YouTubeVisibility = .private
    var youtubeMadeForKids = false

    func isSelected(_ account: ConnectedAccount) -> Bool {
        selectedAccountIDs.contains(account.id)
    }

    mutating func setSelected(_ selected: Bool, account: ConnectedAccount) {
        guard account.availability == .ready else {
            selectedAccountIDs.remove(account.id)
            return
        }
        if selected {
            selectedAccountIDs.insert(account.id)
        } else {
            selectedAccountIDs.remove(account.id)
        }
    }

    func youtubeTitle(accounts: [ConnectedAccount]) -> String? {
        guard selectedAccounts(from: accounts).contains(where: { $0.provider == .youtube }),
              let postText = try? PostText(text) else {
            return nil
        }
        return try? postText.youtubeTitle()
    }

    func hasSelectedAccount(for provider: Provider, accounts: [ConnectedAccount]) -> Bool {
        selectedAccounts(from: accounts).contains { $0.provider == provider }
    }

    func validationIssue(video: LocalVideo?, accounts: [ConnectedAccount]) -> ComposerValidationIssue? {
        guard let video else { return .videoRequired }
        guard let postText = try? PostText(text) else { return .textRequired }
        let selected = selectedAccounts(from: accounts)
        guard !selected.isEmpty else { return .destinationsRequired }
        guard selected.allSatisfy({ $0.availability == .ready }) else { return .unavailableDestination }

        for provider in Provider.allCases where selected.contains(where: { $0.provider == provider }) {
            do {
                try postText.validate(for: provider)
            } catch DomainError.postTextTooLong(let provider, let maximum) {
                return .postTextTooLong(provider: provider, maximum: maximum)
            } catch {
                return .textRequired
            }
        }
        if selected.contains(where: { $0.provider == .instagram }), video.durationSeconds > 180 {
            return .videoTooLong(provider: .instagram, maximumSeconds: 180)
        }

        if selected.contains(where: { $0.provider == .youtube }),
           (try? postText.youtubeTitle()) == nil {
            return .youtubeTitleInvalid
        }
        if selected.contains(where: { $0.provider == .tiktok }) {
            if tiktokDiscloseCommercialContent && !tiktokYourBrand && !tiktokBrandedContent {
                return .tiktokCommercialIdentityRequired
            }
            if tiktokBrandedContent && tiktokPrivacy == .selfOnly {
                return .tiktokBrandedContentCannotBePrivate
            }
        }
        return nil
    }

    func makeDraft(video: LocalVideo?, accounts: [ConnectedAccount]) throws -> DraftPost {
        if let issue = validationIssue(video: video, accounts: accounts) {
            throw issue
        }
        guard let video else { throw ComposerValidationIssue.videoRequired }
        let postText = try PostText(text)
        let destinations = try selectedAccounts(from: accounts).map { account in
            try Destination(account: account, configuration: configuration(for: account.provider))
        }
        return try DraftPost(video: video, text: postText, destinations: destinations)
    }

    private func selectedAccounts(from accounts: [ConnectedAccount]) -> [ConnectedAccount] {
        accounts.filter { selectedAccountIDs.contains($0.id) }
    }

    private func configuration(for provider: Provider) -> ProviderConfiguration {
        switch provider {
        case .instagram:
            .instagram
        case .tiktok:
            .tiktok(.init(
                privacy: tiktokPrivacy,
                allowComments: tiktokAllowComments,
                allowDuet: tiktokAllowDuet,
                allowStitch: tiktokAllowStitch,
                brandedContent: tiktokBrandedContent,
                yourBrand: tiktokYourBrand,
                discloseCommercialContent: tiktokDiscloseCommercialContent,
                aiGenerated: tiktokAIGenerated
            ))
        case .youtube:
            .youtube(.init(visibility: youtubeVisibility, madeForKids: youtubeMadeForKids))
        }
    }
}

extension TikTokPrivacy {
    var composerLabel: String {
        switch self {
        case .publicToEveryone: "Public to everyone"
        case .mutualFollowFriends: "Mutual follow friends"
        case .followerOfCreator: "Followers"
        case .selfOnly: "Self only"
        }
    }
}

extension YouTubeVisibility {
    var composerLabel: String {
        switch self {
        case .public: "Public"
        case .unlisted: "Unlisted"
        case .private: "Private"
        }
    }
}
