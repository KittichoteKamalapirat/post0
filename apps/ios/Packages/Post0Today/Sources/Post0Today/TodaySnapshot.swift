import Foundation

/// What the app tells the widgets about scheduled posts.
/// It holds what a Home Screen widget draws and nothing that could sign in: no tokens, cookies or credentials.
public struct TodaySnapshot: Codable, Equatable, Sendable {
    public static let currentVersion = 1

    public enum Platform: String, Codable, CaseIterable, Sendable {
        case instagram, tiktok, youtube, facebook, threads, linkedin, x, pinterest, other
    }

    /// What the server said about one channel's copy of a post. A post whose time has passed is still `pending`
    /// until the server says otherwise, so the widget never shows a check it has not been told to show.
    public enum Outcome: String, Codable, Sendable {
        case pending, published, failed
    }

    /// One post on one channel, the way the calendar payload delivers it.
    public struct Entry: Codable, Equatable, Hashable, Sendable {
        public var postID: String
        public var channelID: String
        public var platform: Platform
        public var publishTime: Date
        public var title: String
        public var outcome: Outcome
        /// File name inside the store's thumbnail folder.
        public var thumbnail: String?

        public init(
            postID: String,
            channelID: String,
            platform: Platform,
            publishTime: Date,
            title: String,
            outcome: Outcome,
            thumbnail: String? = nil
        ) {
            self.postID = postID
            self.channelID = channelID
            self.platform = platform
            self.publishTime = publishTime
            self.title = title
            self.outcome = outcome
            self.thumbnail = thumbnail
        }
    }

    public var version: Int
    /// The end of the calendar the app had loaded. After it the widgets know nothing, which is not the same as nothing scheduled.
    public var coveredUntil: Date
    public var entries: [Entry]

    public init(coveredUntil: Date, entries: [Entry]) {
        version = Self.currentVersion
        self.coveredUntil = coveredUntil
        self.entries = entries
    }
}
