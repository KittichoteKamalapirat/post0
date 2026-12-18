import Foundation

/// A save that could not reach the server yet. It belongs to one member in one workspace.
struct OutboxItem: Codable, Equatable, Identifiable, Sendable {
    let id: UUID
    let scope: String
    let url: URL
    let note: String?
    let channelIDs: [String]?
    let createdAt: Date

    /// The chosen channels that still exist. A choice whose channels are all gone is left alone, not cleared.
    func channelIDs(within known: Set<String>) -> [String]? {
        guard let channelIDs else { return nil }
        let kept = channelIDs.filter(known.contains)
        return kept.isEmpty && !channelIDs.isEmpty ? nil : kept
    }

    init(id: UUID = UUID(), scope: String, url: URL, note: String?, channelIDs: [String]?, createdAt: Date = Date()) {
        self.id = id
        self.scope = scope
        self.url = url
        self.note = note
        self.channelIDs = channelIDs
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

    /// Sends the waiting saves of this member and workspace, oldest first. An item leaves the outbox only
    /// once the server has it, so a failure keeps it for the next time. The first connection or sign-in
    /// failure stops the run, since the rest would fail the same way.
    @MainActor
    func send(scope: String, knownChannelIDs: Set<String>, using client: InspirationClient) async {
        for item in items(scope: scope) {
            do {
                try await client.save(item.url, note: item.note, channelIDs: item.channelIDs(within: knownChannelIDs))
                remove(item)
            } catch InspirationError.unreachable, InspirationError.signedOut {
                return
            } catch is CancellationError {
                return
            } catch {
                continue
            }
        }
    }

    private func fileURL(_ item: OutboxItem) -> URL {
        directory.appendingPathComponent(item.id.uuidString + ".json")
    }
}
