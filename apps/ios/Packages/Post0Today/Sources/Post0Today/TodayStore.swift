import CryptoKit
import Foundation

/// The snapshot file and its thumbnails in the folder the app and the widgets share.
/// The app writes it, the widgets only read it. Nothing in it can sign anyone in.
public struct TodayStore: Sendable {
    public static let appGroupIdentifier = "group.com.kittishane.post0"

    public let directory: URL

    public init(directory: URL) {
        self.directory = directory
    }

    /// The store in the shared app group container, or nil when the app group is not provisioned.
    public static func appGroup() -> TodayStore? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupIdentifier)
            .map { TodayStore(directory: $0.appendingPathComponent("Today", isDirectory: true)) }
    }

    private var snapshotURL: URL { directory.appendingPathComponent("snapshot.json") }
    private var thumbnailsDirectory: URL { directory.appendingPathComponent("Thumbnails", isDirectory: true) }

    public func load() -> TodaySnapshot? {
        guard let data = try? Data(contentsOf: snapshotURL) else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .millisecondsSince1970
        guard let snapshot = try? decoder.decode(TodaySnapshot.self, from: data),
              snapshot.version == TodaySnapshot.currentVersion else { return nil }
        return snapshot
    }

    /// Returns false, and leaves the file alone, when the posts are the same as what is already stored.
    @discardableResult
    public func save(_ snapshot: TodaySnapshot) throws -> Bool {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .millisecondsSince1970
        encoder.outputFormatting = [.sortedKeys]
        // Compared as written: a date loses a fraction of a millisecond on its way through the file.
        let data = try encoder.encode(snapshot)
        if (try? Data(contentsOf: snapshotURL)) == data { return false }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try data.write(to: snapshotURL, options: .atomic)
        return true
    }

    /// Same address, same file name: a picture already stored is never fetched twice.
    public static func thumbnailName(for url: URL) -> String {
        SHA256.hash(data: Data(url.absoluteString.utf8)).prefix(12).map { String(format: "%02x", $0) }.joined() + ".jpg"
    }

    public func thumbnailURL(named name: String) -> URL {
        thumbnailsDirectory.appendingPathComponent(name)
    }

    public func hasThumbnail(named name: String) -> Bool {
        FileManager.default.fileExists(atPath: thumbnailURL(named: name).path)
    }

    public func writeThumbnail(_ data: Data, named name: String) throws {
        try FileManager.default.createDirectory(at: thumbnailsDirectory, withIntermediateDirectories: true)
        try data.write(to: thumbnailURL(named: name), options: .atomic)
    }

    /// Deletes every stored thumbnail that no entry uses any more.
    public func removeThumbnails(except kept: Set<String>) {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: thumbnailsDirectory.path)) ?? []
        for name in names where !kept.contains(name) {
            try? FileManager.default.removeItem(at: thumbnailURL(named: name))
        }
    }

    /// Removes the snapshot and every thumbnail. Returns whether anything was there.
    @discardableResult
    public func clear() -> Bool {
        guard FileManager.default.fileExists(atPath: directory.path) else { return false }
        try? FileManager.default.removeItem(at: directory)
        return true
    }
}
