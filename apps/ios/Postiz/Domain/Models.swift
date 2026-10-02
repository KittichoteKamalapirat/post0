import Foundation

enum DomainError: Error, Equatable {
    case emptyIdentifier
    case invalidVideo
    case emptyPostText
    case invalidYouTubeTitle
    case postTextTooLong(provider: Provider, maximum: Int)
    case videoTooLong(provider: Provider, maximumSeconds: Int)
    case unavailableAccount
    case providerMismatch
    case noDestinations
    case duplicateDestination
    case invalidTransition
}

struct AccountID: Hashable, Sendable {
    let rawValue: String

    init(_ value: String) throws {
        guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw DomainError.emptyIdentifier
        }
        rawValue = value
    }
}

struct PostID: Hashable, Sendable {
    let rawValue: String

    init(_ value: String) throws {
        guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw DomainError.emptyIdentifier
        }
        rawValue = value
    }
}

struct VideoID: Hashable, Sendable {
    let rawValue: String

    init(_ value: String) throws {
        guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw DomainError.emptyIdentifier
        }
        rawValue = value
    }
}

enum Provider: String, CaseIterable, Hashable, Sendable {
    case instagram
    case tiktok
    case youtube

    var displayName: String {
        switch self {
        case .instagram: "Instagram"
        case .tiktok: "TikTok"
        case .youtube: "YouTube"
        }
    }

    var maximumPostTextLength: Int {
        switch self {
        case .instagram: 2_200
        case .tiktok: 2_000
        case .youtube: 5_000
        }
    }
}

enum AccountAvailability: Equatable, Sendable {
    case ready
    case reconnectRequired
    case unavailable(reason: String)
}

struct ConnectedAccount: Identifiable, Equatable, Sendable {
    let id: AccountID
    let provider: Provider
    let displayName: String
    let availability: AccountAvailability
}

struct LocalVideo: Identifiable, Equatable, Sendable {
    let id: VideoID
    let fileURL: URL
    let byteCount: Int64
    let durationSeconds: Double
    let pixelWidth: Int
    let pixelHeight: Int

    init(
        id: VideoID,
        fileURL: URL,
        byteCount: Int64,
        durationSeconds: Double,
        pixelWidth: Int,
        pixelHeight: Int
    ) throws {
        guard fileURL.isFileURL,
              fileURL.pathExtension.lowercased() == "mp4",
              byteCount > 0,
              durationSeconds.isFinite,
              durationSeconds > 0,
              pixelWidth > 0,
              pixelHeight > 0 else {
            throw DomainError.invalidVideo
        }
        self.id = id
        self.fileURL = fileURL
        self.byteCount = byteCount
        self.durationSeconds = durationSeconds
        self.pixelWidth = pixelWidth
        self.pixelHeight = pixelHeight
    }
}

struct PostText: Equatable, Sendable {
    let value: String

    init(_ value: String) throws {
        guard !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw DomainError.emptyPostText
        }
        self.value = value
    }

    func youtubeTitle() throws -> String {
        guard let line = value.split(whereSeparator: \.isNewline)
            .map({ $0.trimmingCharacters(in: .whitespacesAndNewlines) })
            .first(where: { !$0.isEmpty }) else {
            throw DomainError.invalidYouTubeTitle
        }
        var utf16Length = 0
        let scalars = line.unicodeScalars.prefix { scalar in
            let nextLength = utf16Length + scalar.utf16.count
            guard nextLength <= 100 else { return false }
            utf16Length = nextLength
            return true
        }
        let title = String(scalars)
        guard (2...100).contains(title.utf16.count) else {
            throw DomainError.invalidYouTubeTitle
        }
        return title
    }

    func validate(for provider: Provider) throws {
        guard value.utf16.count <= provider.maximumPostTextLength else {
            throw DomainError.postTextTooLong(provider: provider, maximum: provider.maximumPostTextLength)
        }
    }
}

enum TikTokPrivacy: String, Equatable, Sendable {
    case publicToEveryone = "PUBLIC_TO_EVERYONE"
    case mutualFollowFriends = "MUTUAL_FOLLOW_FRIENDS"
    case followerOfCreator = "FOLLOWER_OF_CREATOR"
    case selfOnly = "SELF_ONLY"
}

struct TikTokConfiguration: Equatable, Sendable {
    let privacy: TikTokPrivacy
    let allowComments: Bool
    let allowDuet: Bool
    let allowStitch: Bool
    let brandedContent: Bool
    let yourBrand: Bool
    let discloseCommercialContent: Bool
    let aiGenerated: Bool
}

enum YouTubeVisibility: String, Equatable, Sendable {
    case `public`
    case unlisted
    case `private`
}

struct YouTubeConfiguration: Equatable, Sendable {
    let visibility: YouTubeVisibility
    let madeForKids: Bool
}

enum ProviderConfiguration: Equatable, Sendable {
    case instagram
    case tiktok(TikTokConfiguration)
    case youtube(YouTubeConfiguration)

    var provider: Provider {
        switch self {
        case .instagram: .instagram
        case .tiktok: .tiktok
        case .youtube: .youtube
        }
    }
}

struct Destination: Equatable, Sendable {
    let account: ConnectedAccount
    let configuration: ProviderConfiguration

    init(account: ConnectedAccount, configuration: ProviderConfiguration) throws {
        guard account.provider == configuration.provider else {
            throw DomainError.providerMismatch
        }
        guard account.availability == .ready else {
            throw DomainError.unavailableAccount
        }
        self.account = account
        self.configuration = configuration
    }
}

struct DraftPost: Equatable, Sendable {
    let video: LocalVideo
    let text: PostText
    let destinations: [Destination]

    init(video: LocalVideo, text: PostText, destinations: [Destination]) throws {
        guard !destinations.isEmpty else { throw DomainError.noDestinations }
        guard Set(destinations.map(\.account.id)).count == destinations.count else {
            throw DomainError.duplicateDestination
        }
        let providers = Provider.allCases.filter { provider in
            destinations.contains(where: { $0.account.provider == provider })
        }
        for provider in providers {
            try text.validate(for: provider)
        }
        if providers.contains(.instagram), video.durationSeconds > 180 {
            throw DomainError.videoTooLong(provider: .instagram, maximumSeconds: 180)
        }
        if providers.contains(.youtube) {
            _ = try text.youtubeTitle()
        }
        self.video = video
        self.text = text
        self.destinations = destinations
    }
}
