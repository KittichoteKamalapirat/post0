import Foundation

enum ComposerValidationIssue: Error, Equatable {
    case mediaRequired
    case photoOnYouTube
    case instagramPhotoRatio(slide: Int)
    case tooManyPhotos(provider: Provider, maximum: Int)
    case textRequired
    case destinationsRequired
    case unavailableDestination
    case tooManyAccounts
    case tiktokPrivacyRequired
    case pinterestSettings
    case youtubeTitleInvalid
    case postTextTooLong(provider: Provider, maximum: Int)
    case videoTooLong(provider: Provider, maximumSeconds: Int)
    case tiktokCommercialIdentityRequired
    case tiktokBrandedContentCannotBePrivate

    var message: String {
        switch self {
        case .mediaRequired:
            "Choose a video or up to \(LocalMedia.maxPhotos) photos."
        case .instagramPhotoRatio(let slide):
            "Instagram needs a different crop for photo \(slide). Use a ratio between 4:5 and 1.91:1 or remove this photo."
        case .photoOnYouTube:
            "YouTube requires a video. Deselect YouTube to share photos."
        case .tooManyPhotos(let provider, let maximum):
            "\(provider.displayName) allows up to \(maximum) photos per post."
        case .textRequired:
            "Add text for your post."
        case .destinationsRequired:
            "Choose at least one connected account."
        case .unavailableDestination:
            "Reconnect unavailable accounts before publishing."
        case .tooManyAccounts:
            "Choose up to 10 accounts."
        case .tiktokPrivacyRequired:
            "Choose who can view your post in TikTok settings."
        case .pinterestSettings:
            "Choose a board for each Pinterest account. Use up to 100 characters for the title and a valid website link."
        case .youtubeTitleInvalid:
            "Choose a YouTube title of 2 to 100 characters."
        case .postTextTooLong(let provider, let maximum):
            provider == .threads ? "Threads allows up to \(maximum) bytes." : "\(provider.displayName) allows up to \(maximum) characters."
        case .videoTooLong(let provider, let maximumSeconds):
            "\(provider.displayName) videos can be up to \(maximumSeconds) seconds."
        case .tiktokCommercialIdentityRequired:
            "Choose Your brand, Branded content, or both for commercial content."
        case .tiktokBrandedContentCannotBePrivate:
            "TikTok branded content cannot use Self only visibility."
        }
    }
}

struct ComposerFormState: Equatable, Codable {
    var text = ""
    var selectedAccountIDs: Set<AccountID> = []
    var coverMilliseconds: Int?
    var tiktokPrivacy: TikTokPrivacy?
    var tiktokInbox: Bool?
    var tiktokAutoMusic: Bool?
    var pinterestBoards: [String: String]?
    var pinTitle: String?
    var pinLink: String?
    var customYouTubeTitle: String?
    var tiktokAllowComments = false
    var tiktokAllowDuet = false
    var tiktokAllowStitch = false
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
        if let title = resolvedCustomTitle {
            return title.unicodeScalars.count >= 2 && title.utf16.count <= 100 && !title.contains(where: \.isNewline) ? title : nil
        }
        return try? postText.youtubeTitle()
    }

    var resolvedCustomTitle: String? {
        guard let title = customYouTubeTitle?.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty else { return nil }
        return title
    }

    func hasSelectedAccount(for provider: Provider, accounts: [ConnectedAccount]) -> Bool {
        selectedAccounts(from: accounts).contains { $0.provider == provider }
    }

    static func mediaIssue(_ media: LocalMedia, for provider: Provider) -> ComposerValidationIssue? {
        if provider == .instagram, let slide = media.invalidInstagramSlide {
            return .instagramPhotoRatio(slide: slide)
        }
        if media.photoCount > provider.maximumPhotoCount {
            return provider == .youtube ? .photoOnYouTube : .tooManyPhotos(provider: provider, maximum: provider.maximumPhotoCount)
        }
        if let limit = provider.maximumVideoSeconds, media.durationSeconds > Double(limit) {
            return .videoTooLong(provider: provider, maximumSeconds: limit)
        }
        return nil
    }

    func validationIssue(video: LocalVideo?, accounts: [ConnectedAccount]) -> ComposerValidationIssue? {
        guard let video else { return .mediaRequired }
        guard let postText = try? PostText(text) else { return .textRequired }
        let selected = selectedAccounts(from: accounts)
        guard !selected.isEmpty else { return .destinationsRequired }
        guard selected.count == selectedAccountIDs.count,
              selected.allSatisfy({ $0.availability == .ready }) else { return .unavailableDestination }
        guard selected.count <= 10 else { return .tooManyAccounts }

        for provider in Provider.allCases where selected.contains(where: { $0.provider == provider }) {
            if let issue = Self.mediaIssue(video, for: provider) { return issue }
            do {
                try postText.validate(for: provider)
            } catch DomainError.postTextTooLong(let provider, let maximum) {
                return .postTextTooLong(provider: provider, maximum: maximum)
            } catch {
                return .textRequired
            }
        }

        for account in selected where account.provider == .pinterest {
            guard let board = pinterestBoards?[account.id.rawValue],
                  board.range(of: #"^[0-9]+$"#, options: .regularExpression) != nil,
                  (pinTitle?.utf16.count ?? 0) <= 100 else { return .pinterestSettings }
            if let link = pinLink, !link.isEmpty {
                guard let url = URL(string: link), ["https", "http"].contains(url.scheme?.lowercased() ?? ""),
                      url.host?.isEmpty == false else { return .pinterestSettings }
            }
        }
        if selected.contains(where: { $0.provider == .youtube }),
           youtubeTitle(accounts: accounts) == nil {
            return .youtubeTitleInvalid
        }
        if selected.contains(where: { $0.provider == .tiktok }), tiktokInbox != true {
            if tiktokDiscloseCommercialContent && !tiktokYourBrand && !tiktokBrandedContent {
                return .tiktokCommercialIdentityRequired
            }
            guard let tiktokPrivacy else { return .tiktokPrivacyRequired }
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
        guard let video else { throw ComposerValidationIssue.mediaRequired }
        let postText = try PostText(text)
        let destinations = try selectedAccounts(from: accounts).map { account in
            try Destination(account: account, configuration: configuration(for: account, isPhoto: video.isPhoto))
        }
        return try DraftPost(video: video, text: postText, destinations: destinations, coverMilliseconds: coverMilliseconds)
    }

    private func selectedAccounts(from accounts: [ConnectedAccount]) -> [ConnectedAccount] {
        accounts.filter { selectedAccountIDs.contains($0.id) }
    }

    private func configuration(for account: ConnectedAccount, isPhoto: Bool) -> ProviderConfiguration {
        switch account.provider {
        case .pinterest:
            .pinterest(board: pinterestBoards?[account.id.rawValue] ?? "", title: pinTitle, link: pinLink)
        case .instagram: .instagram
        case .facebook: .facebook
        case .threads: .threads
        case .linkedin: .linkedin
        case .x: .x
        case .tiktok:
            .tiktok(.init(
                privacy: tiktokPrivacy ?? .selfOnly,
                allowComments: tiktokAllowComments,
                allowDuet: !isPhoto && tiktokAllowDuet,
                allowStitch: !isPhoto && tiktokAllowStitch,
                brandedContent: tiktokBrandedContent,
                yourBrand: tiktokYourBrand,
                discloseCommercialContent: tiktokDiscloseCommercialContent,
                aiGenerated: !isPhoto && tiktokAIGenerated,
                inbox: tiktokInbox == true,
                autoAddMusic: isPhoto && tiktokAutoMusic == true
            ))
        case .youtube:
            .youtube(.init(visibility: youtubeVisibility, madeForKids: youtubeMadeForKids, title: resolvedCustomTitle))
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
