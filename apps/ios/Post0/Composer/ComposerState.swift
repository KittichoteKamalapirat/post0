import Foundation

enum ComposerValidationIssue: Error, Equatable {
    case videoRequired
    case textRequired
    case destinationsRequired
    case unavailableDestination
    case youtubeTitleInvalid
    case postTextTooLong(provider: Provider, maximum: Int)
    case videoTooLong(provider: Provider, maximumSeconds: Int)
    case tiktokPrivacyRequired
    case tiktokCommercialIdentityRequired
    case tiktokBrandedContentCannotBePrivate
    case pinterestBoardRequired
    case titleTooLong(provider: Provider, maximum: Int)
    case firstCommentTooLong(provider: Provider, maximum: Int)
    case instagramTooManyCollaborators(maximum: Int)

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
            "Add a YouTube title of 2 to 100 characters."
        case .postTextTooLong(let provider, let maximum):
            "\(provider.displayName) allows up to \(maximum) characters."
        case .videoTooLong(let provider, let maximumSeconds):
            "\(provider.displayName) videos can be up to \(maximumSeconds) seconds."
        case .tiktokPrivacyRequired:
            "Choose who can view each TikTok post."
        case .tiktokCommercialIdentityRequired:
            "Choose Your brand, Branded content, or both for commercial content."
        case .tiktokBrandedContentCannotBePrivate:
            "Branded content can\u{2019}t be visible to Only me. Choose another audience."
        case .pinterestBoardRequired:
            "Choose a board for each Pinterest account."
        case .titleTooLong(let provider, let maximum):
            "\(provider.displayName) titles can be up to \(maximum) characters."
        case .firstCommentTooLong(let provider, let maximum):
            "\(provider.displayName) comments can be up to \(maximum) characters."
        case .instagramTooManyCollaborators(let maximum):
            "Invite up to \(maximum) Instagram collaborators."
        }
    }
}

struct TikTokComposerSettings: Equatable, Sendable {
    var privacy: TikTokPrivacy?
    var allowComments = false
    var allowDuet = false
    var allowStitch = false
    var discloseCommercialContent = false
    var yourBrand = false
    var brandedContent = false
    var aiGenerated = false
}

struct ComposerFormState: Equatable {
    var text = ""
    var selectedAccountIDs: Set<AccountID> = []
    var tiktokSettingsByAccount: [AccountID: TikTokComposerSettings] = [:]
    var youtubeTitleOverride: String?
    var youtubeVisibility: YouTubeVisibility = .private
    var youtubeMadeForKids = false
    var facebookTitle = ""
    var xReplyAudience: XReplyAudience = .everyone
    var pinterestBoardByAccount: [AccountID: PinterestBoard] = [:]
    var pinterestTitle = ""
    var instagramTrialReel = false
    /// Usernames separated by commas or spaces; a leading @ is optional.
    var instagramCollaboratorsText = ""
    var firstComment = ""

    static let facebookTitleMaximum = 255
    static let pinterestTitleMaximum = 100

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
            if account.provider == .tiktok, tiktokSettingsByAccount[account.id] == nil {
                tiktokSettingsByAccount[account.id] = TikTokComposerSettings()
            }
        } else {
            selectedAccountIDs.remove(account.id)
            pinterestBoardByAccount.removeValue(forKey: account.id)
        }
    }

    func tiktokSettings(for accountID: AccountID) -> TikTokComposerSettings {
        tiktokSettingsByAccount[accountID] ?? TikTokComposerSettings()
    }

    mutating func setTikTokSettings(_ settings: TikTokComposerSettings, for accountID: AccountID) {
        tiktokSettingsByAccount[accountID] = settings
    }

    func tiktokConfiguration(for accountID: AccountID) throws -> TikTokConfiguration {
        let settings = tiktokSettings(for: accountID)
        guard let privacy = settings.privacy else {
            throw ComposerValidationIssue.tiktokPrivacyRequired
        }
        return TikTokConfiguration(
            privacy: privacy,
            allowComments: settings.allowComments,
            allowDuet: settings.allowDuet,
            allowStitch: settings.allowStitch,
            brandedContent: settings.brandedContent,
            yourBrand: settings.yourBrand,
            discloseCommercialContent: settings.discloseCommercialContent,
            aiGenerated: settings.aiGenerated
        )
    }

    var instagramCollaborators: [String] {
        instagramCollaboratorsText
            .split(whereSeparator: { $0 == "," || $0.isWhitespace })
            .map { $0.hasPrefix("@") ? String($0.dropFirst()) : String($0) }
            .filter { !$0.isEmpty }
    }

    var firstCommentText: PostText? {
        Self.trimmed(firstComment).flatMap { try? PostText($0) }
    }

    /// The caption's first line, used as the YouTube title until the person edits it.
    var suggestedYouTubeTitle: String? {
        (try? PostText(text)).flatMap { try? $0.suggestedYouTubeTitle() }?.rawValue
    }

    var youtubeTitleText: String {
        youtubeTitleOverride ?? suggestedYouTubeTitle ?? ""
    }

    var youtubeTitle: YouTubeTitle? {
        try? YouTubeTitle(youtubeTitleText)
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
        if selected.contains(where: { $0.provider == .instagram }),
           instagramCollaborators.count > InstagramConfiguration.maximumCollaborators {
            return .instagramTooManyCollaborators(maximum: InstagramConfiguration.maximumCollaborators)
        }
        if let comment = firstCommentText {
            for provider in Provider.allCases
            where provider.supportsFirstComment && selected.contains(where: { $0.provider == provider }) {
                if comment.value.utf16.count > provider.maximumPostTextLength {
                    return .firstCommentTooLong(provider: provider, maximum: provider.maximumPostTextLength)
                }
            }
        }

        if selected.contains(where: { $0.provider == .youtube }), youtubeTitle == nil {
            return .youtubeTitleInvalid
        }
        if selected.contains(where: { $0.provider == .facebook }),
           facebookTitle.utf16.count > Self.facebookTitleMaximum {
            return .titleTooLong(provider: .facebook, maximum: Self.facebookTitleMaximum)
        }
        if selected.contains(where: { $0.provider == .pinterest }) {
            if selected.contains(where: { $0.provider == .pinterest && pinterestBoardByAccount[$0.id] == nil }) {
                return .pinterestBoardRequired
            }
            if pinterestTitle.utf16.count > Self.pinterestTitleMaximum {
                return .titleTooLong(provider: .pinterest, maximum: Self.pinterestTitleMaximum)
            }
        }
        for account in selected where account.provider == .tiktok {
            let settings = tiktokSettings(for: account.id)
            guard let privacy = settings.privacy else { return .tiktokPrivacyRequired }
            if settings.discloseCommercialContent && !settings.yourBrand && !settings.brandedContent {
                return .tiktokCommercialIdentityRequired
            }
            if settings.brandedContent && privacy == .selfOnly {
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
            try Destination(account: account, configuration: try configuration(for: account))
        }
        return try DraftPost(video: video, text: postText, destinations: destinations,
                             firstComment: firstCommentText)
    }

    private func selectedAccounts(from accounts: [ConnectedAccount]) -> [ConnectedAccount] {
        accounts.filter { selectedAccountIDs.contains($0.id) }
    }

    private func configuration(for account: ConnectedAccount) throws -> ProviderConfiguration {
        switch account.provider {
        case .instagram:
            return .instagram(.init(trialReel: instagramTrialReel, collaborators: instagramCollaborators))
        case .tiktok:
            return .tiktok(try tiktokConfiguration(for: account.id))
        case .youtube:
            guard let title = youtubeTitle else { throw ComposerValidationIssue.youtubeTitleInvalid }
            return .youtube(.init(title: title, visibility: youtubeVisibility, madeForKids: youtubeMadeForKids))
        case .facebook:
            return .facebook(.init(title: Self.trimmed(facebookTitle)))
        case .threads:
            return .threads
        case .linkedin:
            return .linkedin
        case .x:
            return .x(.init(whoCanReply: xReplyAudience))
        case .pinterest:
            guard let board = pinterestBoardByAccount[account.id] else {
                throw ComposerValidationIssue.pinterestBoardRequired
            }
            return .pinterest(.init(board: board, title: Self.trimmed(pinterestTitle)))
        }
    }
}

extension ComposerFormState {
    static func trimmed(_ value: String) -> String? {
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}

extension XReplyAudience {
    var composerLabel: String {
        switch self {
        case .everyone: "Everyone"
        case .following: "Accounts you follow"
        case .mentionedUsers: "Accounts you mention"
        case .subscribers: "Subscribers"
        case .verified: "Verified accounts"
        }
    }
}

extension TikTokPrivacy {
    var composerLabel: String {
        switch self {
        case .publicToEveryone: "Everyone"
        case .mutualFollowFriends: "Friends"
        case .followerOfCreator: "Followers"
        case .selfOnly: "Only me"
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

