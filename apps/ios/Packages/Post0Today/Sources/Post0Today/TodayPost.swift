import Foundation

/// A post as a creator thinks of it: one moment, one piece of content, every channel it goes to.
public struct TodayPost: Equatable, Sendable, Identifiable {
    public let id: String
    public let publishTime: Date
    public let title: String
    public let thumbnail: String?
    /// Distinct platforms, YouTube first because its mark is the widest and must never be covered.
    public let platforms: [TodaySnapshot.Platform]
    /// Failed if any channel failed, published only when every channel is, otherwise pending.
    public let outcome: TodaySnapshot.Outcome

    /// The calendar payload has no key that ties channels together, so channels that share a time to the second and the same
    /// text are one post. That is the shape a multi-channel save submits. The same channel never joins a post twice.
    static func grouping(_ entries: [TodaySnapshot.Entry]) -> [TodayPost] {
        struct Key: Hashable {
            let second: Int
            let title: String
        }
        var groups: [(key: Key, entries: [TodaySnapshot.Entry])] = []
        var open: [Key: [Int]] = [:]
        let ordered = entries.sorted {
            ($0.publishTime, $0.postID, $0.channelID) < ($1.publishTime, $1.postID, $1.channelID)
        }
        for entry in ordered {
            let key = Key(second: Int(entry.publishTime.timeIntervalSince1970.rounded(.down)), title: entry.title)
            if let index = open[key, default: []].first(where: { index in
                !groups[index].entries.contains { $0.channelID == entry.channelID }
            }) {
                groups[index].entries.append(entry)
            } else {
                open[key, default: []].append(groups.count)
                groups.append((key, [entry]))
            }
        }
        return groups.map { TodayPost(entries: $0.entries) }
    }

    private init(entries: [TodaySnapshot.Entry]) {
        let first = entries[0]
        id = first.postID
        publishTime = first.publishTime
        title = first.title
        thumbnail = entries.lazy.compactMap(\.thumbnail).first
        var platforms: [TodaySnapshot.Platform] = []
        for entry in entries where !platforms.contains(entry.platform) { platforms.append(entry.platform) }
        if let youtube = platforms.firstIndex(of: .youtube) { platforms.insert(platforms.remove(at: youtube), at: 0) }
        self.platforms = platforms
        if entries.contains(where: { $0.outcome == .failed }) {
            outcome = .failed
        } else if entries.allSatisfy({ $0.outcome == .published }) {
            outcome = .published
        } else {
            outcome = .pending
        }
    }
}
