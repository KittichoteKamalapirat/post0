import Foundation

enum DomainError: Error, Equatable {
    case emptyIdentifier
    case invalidVideo
    case invalidPhotos
    case instagramPhotoRatio(slide: Int)
    case photoRequiresSupportedChannel
    case emptyPostText
    case invalidYouTubeTitle
    case postTextTooLong(provider: Provider, maximum: Int)
    case videoTooLong(provider: Provider, maximumSeconds: Int)
    case unavailableAccount
    case providerMismatch
    case noDestinations
    case duplicateDestination
    case invalidTransition
    case invalidPublicationWindow
}

struct AccountID: Hashable, Sendable, Codable {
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
    var isNativeSchedule: Bool = true
    var canEditSchedule: Bool?
    var postURL: URL?
    var previewURL: URL?
    var mediaCount: Int = 0
    var hasVideo: Bool = false
    /// Shared by the posts saved together for several channels (the web's batch, or the group of a phone
    /// or agent batch), so the calendar can show them as one item.
    var batch: String?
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

extension Provider {
    var maximumPostTextLength: Int {
        switch self {
        case .instagram: 2_200
        case .tiktok: 2_000
        case .youtube: 5_000
        case .facebook: 63_206
        case .threads: 500
        case .linkedin: 3_000
        case .pinterest: 500
        case .x: 280
        }
    }

    private static let links = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue)

    func captionLength(_ value: String) -> Int {
        if self == .threads { return value.utf8.count }
        guard self == .x else { return value.utf16.count }

        // Match twitter-text v3 weights. Apple's detector approximates its URL grammar.
        var text = value.precomposedStringWithCanonicalMapping
        let matches = Self.links?.matches(in: text, range: NSRange(text.startIndex..., in: text)) ?? []
        for match in matches.reversed() where ["http", "https"].contains(match.url?.scheme ?? "") {
            if let range = Range(match.range, in: text) {
                text.replaceSubrange(range, with: String(repeating: "x", count: 23))
            }
        }
        return text.reduce(0) { sum, character in
            let scalars = character.unicodeScalars
            if scalars.contains(where: { $0.properties.isEmojiPresentation || $0.value == 0xfe0f }) {
                return sum + 2
            }
            return scalars.reduce(sum) { total, scalar in
                switch scalar.value {
                case 0...4351, 8192...8205, 8208...8223, 8242...8247: return total + 1
                default: return total + 2
                }
            }
        }
    }

    var maximumPhotoCount: Int {
        switch self {
        case .pinterest: 1
        case .youtube: 0
        case .x: 4
        default: LocalMedia.maxPhotos
        }
    }

    var maximumVideoSeconds: Int? {
        switch self {
        case .instagram: 180
        case .threads: 300
        case .x: 140
        default: nil
        }
    }
}

enum AccountAvailability: Equatable, Sendable {
    static let paused = AccountAvailability.unavailable(reason: "Paused. Resume in Settings.")
    case ready
    case reconnectRequired
    case unavailable(reason: String)
}

struct ConnectedAccount: Identifiable, Equatable, Sendable {
    let needsDisplayName: Bool
    var canRefreshInfo: Bool { availability == .ready || availability == .paused }
    let id: AccountID
    let provider: Provider
    let displayName: String
    let handle: String?
    let profileImageURL: URL?
    let availability: AccountAvailability

    init(
        id: AccountID,
        provider: Provider,
        displayName: String,
        handle: String? = nil,
        profileImageURL: URL? = nil,
        availability: AccountAvailability,
        needsDisplayName: Bool = false
    ) {
        self.needsDisplayName = needsDisplayName
        self.id = id
        self.provider = provider
        self.displayName = displayName
        self.handle = handle
        self.profileImageURL = profileImageURL
        self.availability = availability
    }

    var summary: ChannelSummary {
        ChannelSummary(id: id.rawValue, name: displayName, provider: provider, pictureURL: profileImageURL)
    }
}

typealias LocalVideo = LocalMedia

struct LocalMedia: Identifiable, Equatable, Sendable {
    struct File: Equatable, Sendable {
        let url: URL
        let byteCount: Int64
        let width: Int
        let height: Int

        var isPhoto: Bool { url.pathExtension.lowercased() == "jpg" }
    }

    static let maxPhotos = 10
    static let maxPhotoBytes: Int64 = 10 * 1_024 * 1_024
    let id: VideoID
    let files: [File]
    let durationSeconds: Double

    var fileURLs: [URL] { files.map(\.url) }
    var fileURL: URL { files[0].url }
    var pixelWidth: Int { files[0].width }
    var pixelHeight: Int { files[0].height }
    var byteCount: Int64 { files.reduce(0) { $0 + $1.byteCount } }
    var isPhoto: Bool { files[0].isPhoto }
    var photoCount: Int { isPhoto ? files.count : 0 }

    var invalidInstagramSlide: Int? {
        guard isPhoto, let index = files.firstIndex(where: { photo in
            let ratio = Double(photo.width) / Double(photo.height)
            return !(0.8...1.91).contains(ratio)
        }) else { return nil }
        return index + 1
    }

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
        self.files = [File(url: fileURL, byteCount: byteCount, width: pixelWidth, height: pixelHeight)]
        self.durationSeconds = durationSeconds
    }

    init(id: VideoID, photos: [File]) throws {
        guard (1...Self.maxPhotos).contains(photos.count),
              Set(photos.map(\.url)).count == photos.count,
              photos.allSatisfy({
                  $0.url.isFileURL && $0.isPhoto &&
                  $0.byteCount > 0 && $0.byteCount <= Self.maxPhotoBytes &&
                  $0.width > 0 && $0.height > 0
              }) else { throw DomainError.invalidPhotos }
        self.id = id
        self.files = photos
        self.durationSeconds = 0
    }

    func replacingPhotoURLs(_ urls: [URL]) throws -> LocalMedia {
        let photos = try urls.map { url in
            guard let file = files.first(where: { $0.url == url }) else { throw DomainError.invalidPhotos }
            return file
        }
        return try LocalMedia(id: id, photos: photos)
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
        guard title.unicodeScalars.count >= 2, title.utf16.count <= 100 else {
            throw DomainError.invalidYouTubeTitle
        }
        return title
    }

    func validate(for provider: Provider) throws {
        guard provider.captionLength(value) <= provider.maximumPostTextLength else {
            throw DomainError.postTextTooLong(provider: provider, maximum: provider.maximumPostTextLength)
        }
    }
}

enum TikTokPrivacy: String, Equatable, Sendable, Codable {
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
    var inbox = false
    var autoAddMusic = false
}

enum YouTubeVisibility: String, Equatable, Sendable, Codable {
    case `public`
    case unlisted
    case `private`
}

struct YouTubeConfiguration: Equatable, Sendable {
    let visibility: YouTubeVisibility
    let madeForKids: Bool
    var title: String?
}

enum ProviderConfiguration: Equatable, Sendable {
    case instagram
    case tiktok(TikTokConfiguration)
    case youtube(YouTubeConfiguration)
    case facebook
    case threads
    case linkedin
    case x
    case pinterest(board: String, title: String?, link: String?)

    var provider: Provider {
        switch self {
        case .instagram: .instagram
        case .tiktok: .tiktok
        case .youtube: .youtube
        case .facebook: .facebook
        case .threads: .threads
        case .linkedin: .linkedin
        case .pinterest: .pinterest
        case .x: .x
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
    let scheduledFor: Date?
    let coverMilliseconds: Int?

    init(video: LocalVideo, text: PostText, destinations: [Destination], scheduledFor: Date? = nil,
         coverMilliseconds: Int? = nil) throws {
        self.coverMilliseconds = coverMilliseconds
        guard !destinations.isEmpty else { throw DomainError.noDestinations }
        guard Set(destinations.map(\.account.id)).count == destinations.count,
              destinations.count <= 10 else {
            throw DomainError.duplicateDestination
        }
        let providers = Provider.allCases.filter { provider in
            destinations.contains(where: { $0.account.provider == provider })
        }
        for provider in providers {
            try text.validate(for: provider)
            if provider == .instagram, let slide = video.invalidInstagramSlide {
                throw DomainError.instagramPhotoRatio(slide: slide)
            }
            guard video.photoCount <= provider.maximumPhotoCount else {
                throw DomainError.photoRequiresSupportedChannel
            }
            if let limit = provider.maximumVideoSeconds, video.durationSeconds > Double(limit) {
                throw DomainError.videoTooLong(provider: provider, maximumSeconds: limit)
            }
        }
        for destination in destinations {
            if case .youtube(let settings) = destination.configuration {
                if let title = settings.title {
                    guard title.unicodeScalars.count >= 2, title.utf16.count <= 100,
                          !title.contains(where: \.isNewline) else { throw DomainError.invalidYouTubeTitle }
                } else {
                    _ = try text.youtubeTitle()
                }
            }
        }
        if let scheduledFor, scheduledFor <= Date().addingTimeInterval(60) {
            throw DomainError.invalidPublicationWindow
        }
        self.video = video
        self.text = text
        self.destinations = destinations
        self.scheduledFor = scheduledFor
    }
}

struct ChannelGroup: Codable, Identifiable, Equatable, Sendable {
    let id: String
    var name: String
    var ids: [String]

    func members(in accounts: [ConnectedAccount]) -> [ConnectedAccount] {
        let byID = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id.rawValue, $0) })
        return ids.compactMap { byID[$0] }
    }
}

struct ChannelGroupsSnapshot: Codable, Equatable, Sendable {
    let organizationId: String
    let revision: Int
    var groups: [ChannelGroup]
}

extension ChannelGroupsSnapshot {
    mutating func move(channel: String, from source: String?, to target: String?) -> Bool {
        guard source != target else { return false }
        if let source, !groups.contains(where: { $0.id == source && $0.ids.contains(channel) }) { return false }
        if let target {
            guard let i = groups.firstIndex(where: { $0.id == target }), !groups[i].ids.contains(channel) else { return false }
            groups[i].ids.append(channel)
        }
        if let source, let i = groups.firstIndex(where: { $0.id == source }) {
            groups[i].ids.removeAll { $0 == channel }
            if groups[i].ids.isEmpty { groups.remove(at: i) }
        }
        return true
    }
}

/// The answers to "How did you hear about Post0?". Raw values match `heardFromSources` on the server.
enum HeardFromSource: String, CaseIterable, Sendable {
    case google, chatgpt, claude, tiktok, instagram, youtube, x, reddit
    case appStore = "app_store"
    case directory, friend, message, other

    var title: String {
        switch self {
        case .google: "Google or another search"
        case .chatgpt: "ChatGPT"
        case .claude: "Claude"
        case .tiktok: "TikTok"
        case .instagram: "Instagram"
        case .youtube: "YouTube"
        case .x: "X"
        case .reddit: "Reddit"
        case .appStore: "App Store"
        case .directory: "A list of tools or apps"
        case .friend: "A friend or colleague"
        case .message: "An email or message from us"
        case .other: "Somewhere else"
        }
    }

    /// The answer's logo. Platforms use their app-icon tile, AI apps and Google their mark,
    /// and the answers with no brand a neutral symbol.
    var icon: HeardFromIcon {
        switch self {
        case .google: .mark("GoogleG")
        case .chatgpt: .mark("ClientChatGPT")
        case .claude: .mark("ClientClaude")
        case .tiktok: .tile("PlatformTikTok")
        case .instagram: .tile("PlatformInstagram")
        case .youtube: .tile("PlatformYouTube")
        case .x: .tile("PlatformX")
        case .reddit: .tile("PlatformReddit")
        case .appStore: .symbol("apps.iphone")
        case .directory: .symbol("list.bullet")
        case .friend: .symbol("person.2")
        case .message: .symbol("envelope")
        case .other: .symbol("ellipsis")
        }
    }
}

enum HeardFromIcon: Equatable, Sendable {
    /// A full app-icon tile, drawn by `ChannelIcon`.
    case tile(String)
    /// A bare logo, drawn on a neutral tile.
    case mark(String)
    /// An SF Symbol, drawn on a neutral tile.
    case symbol(String)
}
