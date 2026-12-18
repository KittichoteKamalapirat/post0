import Foundation

struct Inspiration: Equatable, Identifiable, Sendable {
    let id: String
    let url: URL
    let platform: String
    var title: String?
    var author: String?
    var cover: URL?
    var note: String?
    var usedAt: Date?
    let createdAt: Date
    var channelIDs: [String]

    var provider: Provider? { Provider(integrationIdentifier: platform) }
    var isUsed: Bool { usedAt != nil }
    var displayTitle: String { InspirationWire.title(title, provider: provider) }
    var creatorName: String? { InspirationWire.creator(author) }
}

extension Inspiration: Decodable {
    private enum CodingKeys: String, CodingKey {
        case id, url, platform, title, author, cover, note, usedAt, createdAt
        case channelIDs = "channelIds"
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decode(String.self, forKey: .id)
        url = try values.decode(URL.self, forKey: .url)
        platform = try values.decode(String.self, forKey: .platform)
        title = try values.decodeIfPresent(String.self, forKey: .title)
        author = try values.decodeIfPresent(String.self, forKey: .author)
        cover = InspirationWire.coverURL(try values.decodeIfPresent(String.self, forKey: .cover))
        note = try values.decodeIfPresent(String.self, forKey: .note)
        usedAt = try values.decodeIfPresent(Date.self, forKey: .usedAt)
        createdAt = try values.decode(Date.self, forKey: .createdAt)
        channelIDs = try values.decode([String].self, forKey: .channelIDs)
    }
}

struct InspirationPreview: Equatable, Sendable {
    let url: URL
    let platform: String
    var title: String?
    var author: String?
    var cover: URL?
    var saved: Inspiration?

    var provider: Provider? { Provider(integrationIdentifier: platform) }
    var displayTitle: String { InspirationWire.title(title, provider: provider) }
    var creatorName: String? { InspirationWire.creator(author) }
}

extension InspirationPreview: Decodable {
    private enum CodingKeys: String, CodingKey { case url, platform, title, author, cover, saved }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        url = try values.decode(URL.self, forKey: .url)
        platform = try values.decode(String.self, forKey: .platform)
        title = try values.decodeIfPresent(String.self, forKey: .title)
        author = try values.decodeIfPresent(String.self, forKey: .author)
        cover = InspirationWire.coverURL(try values.decodeIfPresent(String.self, forKey: .cover))
        saved = try values.decodeIfPresent(Inspiration.self, forKey: .saved)
    }
}

struct InspirationPage: Equatable, Decodable, Sendable {
    let pages: Int
    let results: [Inspiration]
}

/// What the library can be narrowed to. `nil` fields leave that filter off.
struct InspirationFilter: Equatable, Sendable {
    var provider: Provider?
    var channelID: String?
    var unusedOnly = false

    var isActive: Bool { provider != nil || channelID != nil || unusedOnly }
}

/// A change to one saved video. A nil field is left alone on the server.
struct InspirationChange: Equatable, Sendable {
    var note: String?
    var channelIDs: [String]?
    var used: Bool?
}

enum InspirationError: Error, Equatable {
    case signedOut
    case notFound
    /// The server refused the request and said why, such as an unsupported link.
    case rejected(String)
    /// The network or the server could not be reached; the same request may work later.
    case unreachable
}

enum InspirationWire {
    static let unsupportedLinkMessage = "Post0 can save Instagram, TikTok and YouTube links."

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let value = try decoder.singleValueContainer().decode(String.self)
            if let date = try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(value) { return date }
            return try Date.ISO8601FormatStyle().parse(value)
        }
        return decoder
    }()

    static let maximumNoteLength = 2000

    /// Where the share extension sends people to see what they saved.
    static let openURL = URL(string: "post0://inspiration")!

    static func isOpenURL(_ url: URL) -> Bool {
        url.scheme == openURL.scheme && url.host == openURL.host && url.path.isEmpty
            && url.user == nil && url.port == nil && url.query == nil && url.fragment == nil
    }

    /// Title, author and cover are often missing, so a video is still named by where it came from.
    static func title(_ title: String?, provider: Provider?) -> String {
        if let title = title?.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty { return title }
        return provider.map { "\($0.displayName) video" } ?? "Saved video"
    }

    /// The creator exactly as the provider names them: a display name on YouTube and Instagram, an @handle on TikTok.
    static func creator(_ author: String?) -> String? {
        guard let author = author?.trimmingCharacters(in: .whitespacesAndNewlines), !author.isEmpty else { return nil }
        return author
    }

    /// Covers are shown from the network, so only secure addresses count. Local development servers are plain http.
    static func coverURL(_ value: String?) -> URL? {
        guard let value, let url = URL(string: value), let host = url.host, url.user == nil, url.password == nil else { return nil }
        return url.scheme == "https" || (url.scheme == "http" && ["localhost", "127.0.0.1"].contains(host)) ? url : nil
    }
}
