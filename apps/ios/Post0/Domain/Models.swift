import Foundation

enum DomainError: Error, Equatable {
    case emptyIdentifier
    case invalidVideo
    case emptyPostText
    case invalidYouTubeTitle
    case invalidPinterestBoard
    case postTextTooLong(provider: Provider, maximum: Int)
    case videoTooLong(provider: Provider, maximumSeconds: Int)
    case unavailableAccount
    case providerMismatch
    case noDestinations
    case duplicateDestination
    case invalidTransition
    case invalidPublicationWindow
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

struct PublicationWindow: Equatable, Sendable {
    let start: Date
    let end: Date

    init(start: Date, end: Date) throws {
        guard start <= end, end.timeIntervalSince(start) <= 61 * 86_400 else {
            throw DomainError.invalidPublicationWindow
        }
        self.start = start
        self.end = end
    }

    static func recent(around now: Date) -> PublicationWindow {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let today = calendar.startOfDay(for: now)
        let start = calendar.date(byAdding: .day, value: -30, to: today)!
        let dayAfterEnd = calendar.date(byAdding: .day, value: 31, to: today)!
        return try! PublicationWindow(start: start, end: dayAfterEnd.addingTimeInterval(-0.001))
    }

    func contains(_ date: Date) -> Bool {
        start <= date && date <= end
    }
}

struct PublicationRow: Identifiable, Equatable, Sendable {
    let id: PostID
    let channel: PublicationChannel
    let preview: String
    let publishTime: Date
    let status: PublicationStatus
    let isRecurring: Bool
    let failureCode: String?

    init(id: PostID, channel: PublicationChannel, preview: String, publishTime: Date,
         status: PublicationStatus, isRecurring: Bool, failureCode: String? = nil) {
        self.id = id
        self.channel = channel
        self.preview = preview
        self.publishTime = publishTime
        self.status = status
        self.isRecurring = isRecurring
        self.failureCode = failureCode
    }
}

struct PublicationChannel: Equatable, Sendable {
    let id: AccountID
    let name: String
    let platform: PublicationPlatform
    let picture: URL?
}

enum PublicationPlatform: Equatable, Sendable {
    case supported(Provider)
    case other(label: String)
}

enum PublicationStatus: Equatable, Sendable {
    case pending(scheduledFor: Date)
    case processing
    case published
    case failed
    case unknown(UnknownPublicationReason)
}

enum UnknownPublicationReason: Equatable, Sendable {
    case unrecognizedState
    case recurringProjection
}

struct PublicationSnapshot: Equatable, Sendable {
    let window: PublicationWindow
    let observedAt: Date
    let rows: [PublicationRow]
    let omittedInvalidRowCount: Int
}

enum PublicationHistoryState: Equatable {
    case idle
    case loading(previous: PublicationSnapshot?)
    case loaded(PublicationSnapshot)
    case failed(previous: PublicationSnapshot?)

    var snapshot: PublicationSnapshot? {
        switch self {
        case .idle: nil
        case .loading(let previous), .failed(let previous): previous
        case .loaded(let snapshot): snapshot
        }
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
    case facebook
    case threads
    case linkedin
    case x
    case pinterest

    var displayName: String {
        switch self {
        case .instagram: "Instagram"
        case .tiktok: "TikTok"
        case .youtube: "YouTube"
        case .facebook: "Facebook"
        case .threads: "Threads"
        case .linkedin: "LinkedIn"
        case .x: "X"
        case .pinterest: "Pinterest"
        }
    }

    /// Platforms where Post0 can post a first comment right after the video.
    var supportsFirstComment: Bool {
        switch self {
        case .instagram, .facebook, .threads, .linkedin, .x: true
        case .tiktok, .youtube, .pinterest: false
        }
    }

    var maximumPostTextLength: Int {
        switch self {
        case .instagram: 2_200
        case .tiktok: 2_000
        case .youtube: 5_000
        case .facebook: 63_206
        case .threads: 500
        case .linkedin: 3_000
        case .x: 280
        case .pinterest: 500
        }
    }
}

enum AccountAvailability: Equatable, Sendable {
    case ready
    case reconnectRequired
    case unavailable(reason: String)
}

/// Who is signed in, from `user/self`. `scope` keys per-user data such as
/// pending publications; name and email are shown on the Account tab.
struct SignedInUser: Equatable, Sendable {
    let scope: String
    let name: String
    let email: String
}

struct ConnectedAccount: Identifiable, Equatable, Sendable {
    let id: AccountID
    let provider: Provider
    let displayName: String
    let profileImageURL: URL?
    let availability: AccountAvailability

    init(
        id: AccountID,
        provider: Provider,
        displayName: String,
        profileImageURL: URL? = nil,
        availability: AccountAvailability
    ) {
        self.id = id
        self.provider = provider
        self.displayName = displayName
        self.profileImageURL = profileImageURL
        self.availability = availability
    }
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

    func suggestedYouTubeTitle() throws -> YouTubeTitle {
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
        return try YouTubeTitle(String(scalars))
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

struct YouTubeTitle: Equatable, Sendable {
    let rawValue: String

    init(_ value: String) throws {
        let title = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (2...100).contains(title.utf16.count) else {
            throw DomainError.invalidYouTubeTitle
        }
        rawValue = title
    }
}

struct YouTubeConfiguration: Equatable, Sendable {
    let title: YouTubeTitle
    let visibility: YouTubeVisibility
    let madeForKids: Bool
}

struct InstagramConfiguration: Equatable, Sendable {
    static let maximumCollaborators = 3

    /// A Trial Reel is shown to people who don't follow the account first.
    var trialReel = false
    /// Instagram usernames invited as collaborators, without the @.
    var collaborators: [String] = []
}

struct FacebookConfiguration: Equatable, Sendable {
    /// Optional video title. The caption is sent as the video description.
    let title: String?
}

enum XReplyAudience: String, CaseIterable, Equatable, Sendable {
    case everyone
    case following
    case mentionedUsers
    case subscribers
    case verified
}

struct XConfiguration: Equatable, Sendable {
    let whoCanReply: XReplyAudience
}

struct PinterestBoard: Identifiable, Hashable, Sendable {
    let id: String
    let name: String

    init(id: String, name: String) throws {
        guard !id.isEmpty, id.allSatisfy(\.isNumber) else { throw DomainError.invalidPinterestBoard }
        self.id = id
        self.name = name
    }
}

struct PinterestConfiguration: Equatable, Sendable {
    let board: PinterestBoard
    /// Optional Pin title, up to 100 characters. The caption is sent as the Pin description.
    let title: String?
}

enum ProviderConfiguration: Equatable, Sendable {
    case instagram(InstagramConfiguration)
    case tiktok(TikTokConfiguration)
    case youtube(YouTubeConfiguration)
    case facebook(FacebookConfiguration)
    case threads
    case linkedin
    case x(XConfiguration)
    case pinterest(PinterestConfiguration)

    var provider: Provider {
        switch self {
        case .instagram: .instagram
        case .tiktok: .tiktok
        case .youtube: .youtube
        case .facebook: .facebook
        case .threads: .threads
        case .linkedin: .linkedin
        case .x: .x
        case .pinterest: .pinterest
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
    /// Posted as a reply right after the video, on destinations whose
    /// platform supports it.
    let firstComment: PostText?

    init(video: LocalVideo, text: PostText, destinations: [Destination], firstComment: PostText? = nil) throws {
        guard !destinations.isEmpty else { throw DomainError.noDestinations }
        guard Set(destinations.map(\.account.id)).count == destinations.count else {
            throw DomainError.duplicateDestination
        }
        let providers = Provider.allCases.filter { provider in
            destinations.contains(where: { $0.account.provider == provider })
        }
        for provider in providers {
            try text.validate(for: provider)
            if provider.supportsFirstComment {
                try firstComment?.validate(for: provider)
            }
        }
        if providers.contains(.instagram), video.durationSeconds > 180 {
            throw DomainError.videoTooLong(provider: .instagram, maximumSeconds: 180)
        }
        self.video = video
        self.text = text
        self.destinations = destinations
        self.firstComment = firstComment
    }
}
