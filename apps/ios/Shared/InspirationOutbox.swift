import Foundation

/// A save that could not reach the server yet. It belongs to one member in one workspace.
struct OutboxItem: Codable, Equatable, Identifiable, Sendable {
    let id: UUID
    let scope: String
    let url: URL
    let note: String?
    let channelIDs: [String]?
    /// Set when the person had not seen that the video was saved before, see `InspirationClient.save`.
    let addsToSaved: Bool
    let createdAt: Date

    /// The chosen channels that still exist. A choice whose channels are all gone is left alone, not cleared.
    func channelIDs(within known: Set<String>) -> [String]? {
        guard let channelIDs else { return nil }
        let kept = channelIDs.filter(known.contains)
        return kept.isEmpty && !channelIDs.isEmpty ? nil : kept
    }

    init(id: UUID = UUID(), scope: String, url: URL, note: String?, channelIDs: [String]?, addsToSaved: Bool,
         createdAt: Date = Date()) {
        self.id = id
        self.scope = scope
        self.url = url
        self.note = note
        self.channelIDs = channelIDs
        self.addsToSaved = addsToSaved
        self.createdAt = createdAt
    }
}

/// Saves waiting for a connection. Each item is its own file, so the extension adding one while the
/// app sends another never rewrites a file the other side is using.
struct InspirationOutbox: Sendable {
    let directory: URL

    static func shared() -> InspirationOutbox? {
        SharedContainer.directory(named: "Inspiration").map { InspirationOutbox(directory: $0.appendingPathComponent("Outbox", isDirectory: true)) }
    }

    func add(_ item: OutboxItem) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try JSONEncoder().encode(item).write(to: fileURL(item), options: .atomic)
    }

    func items(scope: String) -> [OutboxItem] {
        let files = (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "json" }
            .compactMap { try? JSONDecoder().decode(OutboxItem.self, from: Data(contentsOf: $0)) }
            .filter { $0.scope == scope }
            .sorted { ($0.createdAt, $0.id.uuidString) < ($1.createdAt, $1.id.uuidString) }
    }

    func remove(_ item: OutboxItem) {
        try? FileManager.default.removeItem(at: fileURL(item))
    }

    struct Result: Equatable {
        var sent = 0
        /// Why the server will never take one of them, in its own words.
        var refusal: String?
    }

    /// Sends the waiting saves of this member and workspace, oldest first. An item leaves the outbox once the
    /// server has it or refused it for good; any other failure keeps it for the next time.
    /// The first connection or sign-in failure stops the run, since the rest would fail the same way. So does
    /// `isCurrent` turning false: after a workspace switch the rest would land in the wrong workspace.
    @MainActor
    @discardableResult
    func send(scope: String, knownChannelIDs: Set<String>, using client: InspirationClient,
              while isCurrent: () -> Bool) async -> Result {
        var result = Result()
        for item in items(scope: scope) where isCurrent() {
            do {
                try await client.save(item.url, note: item.note, channelIDs: item.channelIDs(within: knownChannelIDs),
                                      addingToSaved: item.addsToSaved)
                remove(item)
                result.sent += 1
            } catch InspirationError.rejected(let reason) {
                remove(item)
                result.refusal = reason
            } catch InspirationError.unreachable, InspirationError.signedOut {
                break
            } catch is CancellationError {
                break
            } catch {
                continue
            }
        }
        return result
    }

    private func fileURL(_ item: OutboxItem) -> URL {
        directory.appendingPathComponent(item.id.uuidString + ".json")
    }
}
