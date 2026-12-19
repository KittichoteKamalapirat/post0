import Foundation

/// The non-secret files the app and its extensions share through the app group.
enum SharedContainer {
    static let groupIdentifier = "group.com.kittishane.post0"

    static func directory(named name: String, in root: URL? = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: groupIdentifier)) -> URL? {
        root?.appendingPathComponent(name, isDirectory: true)
    }
}

/// The channels of the signed-in workspace, so the share extension can draw its tiles at once.
struct ChannelSnapshot: Codable, Equatable, Sendable {
    let scope: String
    let channels: [ChannelSummary]
}

struct ChannelSnapshotStore: Sendable {
    let file: URL

    static func shared() -> ChannelSnapshotStore? {
        SharedContainer.directory(named: "Inspiration").map { ChannelSnapshotStore(file: $0.appendingPathComponent("channels.json")) }
    }

    func save(_ snapshot: ChannelSnapshot) throws {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(snapshot).write(to: file, options: .atomic)
    }

    func load(scope: String) -> [ChannelSummary] {
        guard let data = try? Data(contentsOf: file),
              let snapshot = try? JSONDecoder().decode(ChannelSnapshot.self, from: data),
              snapshot.scope == scope else { return [] }
        return snapshot.channels
    }

    func clear() {
        try? FileManager.default.removeItem(at: file)
    }
}
