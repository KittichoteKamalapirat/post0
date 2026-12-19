import CryptoKit
import Foundation

struct LocalDraft: Identifiable, Equatable, Sendable {
    let id: UUID
    let text: String
    let updatedAt: Date
    let photoCount: Int
    let hasVideo: Bool
    let selectedAccountIDs: Set<AccountID>
    var hasLocalCover = false
    var previewURL: URL?
    var syncStatus: DraftSyncStatus = .device
    var base: DraftReference?

    // A cached copy uses a device UUID. After a web edit its row may be
    // replaced by the server summary with a different local UUID.
    func refreshed(in rows: [LocalDraft]) -> LocalDraft? {
        if syncStatus == .synced, let base {
            return rows.first { $0.base?.id == base.id }
        }
        return rows.first { $0.id == id }
    }

    var isEditable: Bool { syncStatus != .webOnly }
    var statusLabel: String {
        switch syncStatus {
        case .synced: "Synced"
        case .pending: "Waiting to sync"
        case .needsChannel: "Choose a channel to sync"
        case .conflict: "Changed elsewhere · Save as a copy"
        case .webOnly: "Edit on the web"
        case .device: "On this device"
        case .failed: "Couldn't sync · Review draft"
        }
    }
}

struct RestoredDraft: Sendable {
    let form: ComposerFormState
    let video: LocalVideo?
}

actor LocalDraftStore {
    private struct Manifest: Codable {
        enum Attachment: Codable, Equatable {
            case video
            case photos(count: Int)
        }

        var form: ComposerFormState
        let updatedAt: Date
        let attachment: Attachment?

        var base: DraftReference?
        var status: DraftSyncStatus?
        var receipts: [UploadedFile]?

        func summary(id: UUID, directory: URL) -> LocalDraft {
            let count: Int
            if case .photos(let total) = attachment { count = total } else { count = 0 }
            let file = attachment == .video ? "video.mp4" : "0.jpg"
            return LocalDraft(id: id, text: form.text, updatedAt: updatedAt, photoCount: count,
                              hasVideo: attachment == .video, selectedAccountIDs: form.selectedAccountIDs,
                              hasLocalCover: form.coverMilliseconds != nil,
                              previewURL: attachment == nil ? nil : directory.appending(path: file),
                              syncStatus: status ?? .device, base: base)
        }
    }

    private let root: URL
    private let files = FileManager.default

    init(root: URL = URL.applicationSupportDirectory.appending(path: "Post0/SavedDrafts/v1")) {
        self.root = root
    }

    func list(ownerScope: String) throws -> [LocalDraft] {
        let directory = ownerDirectory(ownerScope)
        guard files.fileExists(atPath: directory.path) else { return [] }
        let entries = try files.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
        return entries.compactMap { entry -> LocalDraft? in
            guard let id = UUID(uuidString: entry.lastPathComponent) else { return nil }
            return try? readManifest(in: entry).summary(id: id, directory: entry)
        }.sorted { $0.updatedAt > $1.updatedAt }
    }

    @discardableResult
    func save(ownerScope: String, id: UUID? = nil, form: ComposerFormState, video: LocalVideo?,
              base: DraftReference? = nil, status: DraftSyncStatus = .device, receipts: [UploadedFile]? = nil) throws -> LocalDraft {
        let owner = ownerDirectory(ownerScope)
        let draftID = id ?? UUID()
        let destination = owner.appending(path: draftID.uuidString, directoryHint: .isDirectory)
        try files.createDirectory(at: owner, withIntermediateDirectories: true)

        // Commit the form and media together so a failed edit leaves the saved copy intact.
        let staging = try files.url(for: .itemReplacementDirectory, in: .userDomainMask,
                                    appropriateFor: owner, create: true)
        defer { try? files.removeItem(at: staging) }
        let attachment: Manifest.Attachment?
        if let video, video.isPhoto {
            for (index, source) in video.fileURLs.enumerated() {
                try files.copyItem(at: source, to: staging.appending(path: "\(index).jpg"))
            }
            attachment = .photos(count: video.fileURLs.count)
        } else if let video {
            try files.copyItem(at: video.fileURL, to: staging.appending(path: "video.mp4"))
            attachment = .video
        } else {
            attachment = nil
        }
        let manifest = Manifest(form: form, updatedAt: Date(), attachment: attachment, base: base, status: status, receipts: receipts)
        try JSONEncoder().encode(manifest).write(to: staging.appending(path: "draft.json"))
        if files.fileExists(atPath: destination.path) {
            _ = try files.replaceItemAt(destination, withItemAt: staging)
        } else {
            try files.moveItem(at: staging, to: destination)
        }
        return manifest.summary(id: draftID, directory: destination)
    }

    func receipts(ownerScope: String, id: UUID) throws -> [UploadedFile]? {
        try readManifest(in: ownerDirectory(ownerScope).appending(path: id.uuidString)).receipts
    }

    func remember(ownerScope: String, draft: LocalDraft, files: [UploadedFile]) throws {
        let directory = ownerDirectory(ownerScope).appending(path: draft.id.uuidString)
        var manifest = try readManifest(in: directory)
        guard manifest.updatedAt == draft.updatedAt else { throw DraftSyncError.stale }
        manifest.receipts = files
        try JSONEncoder().encode(manifest).write(to: directory.appending(path: "draft.json"), options: .atomic)
    }

    func acknowledge(ownerScope: String, draft: LocalDraft, remote: SharedDraft) throws {
        let directory = ownerDirectory(ownerScope).appending(path: draft.id.uuidString)
        var manifest = try readManifest(in: directory)
        guard manifest.updatedAt == draft.updatedAt else { throw DraftSyncError.stale }
        manifest.status = .synced
        manifest.base = remote.reference
        manifest.form.text = remote.text
        manifest.receipts = remote.media.map { UploadedFile(id: $0.id, path: $0.path) }
        try JSONEncoder().encode(manifest).write(to: directory.appending(path: "draft.json"), options: .atomic)
    }

    func restore(ownerScope: String, id: UUID, videos: VideoStore) async throws -> RestoredDraft {
        let directory = ownerDirectory(ownerScope).appending(path: id.uuidString)
        let manifest = try readManifest(in: directory)
        let video: LocalVideo?
        switch manifest.attachment {
        case .video:
            video = try await videos.importFile(at: directory.appending(path: "video.mp4"))
        case .photos(let count):
            guard (1...LocalMedia.maxPhotos).contains(count) else { throw CocoaError(.fileReadCorruptFile) }
            let urls = (0..<count).map { directory.appending(path: "\($0).jpg") }
            video = try await videos.importPhotos(at: urls)
        case nil:
            video = nil
        }
        return RestoredDraft(form: manifest.form, video: video)
    }

    func evict(ownerScope: String, cached: LocalDraft) throws {
        let directory = ownerDirectory(ownerScope).appending(path: cached.id.uuidString)
        let manifest = try readManifest(in: directory)
        guard manifest.status == .synced, manifest.updatedAt == cached.updatedAt,
              manifest.base == cached.base else { return }
        try files.removeItem(at: directory)
    }

    func moveDrafts(from source: String, to destination: String) throws {
        guard source != destination else { return }
        let target = ownerDirectory(destination)
        for draft in try list(ownerScope: source) {
            try files.createDirectory(at: target, withIntermediateDirectories: true)
            let original = ownerDirectory(source).appending(path: draft.id.uuidString)
            var output = target.appending(path: draft.id.uuidString)
            var manifest = try readManifest(in: original)
            if files.fileExists(atPath: output.path) {
                // Preserve both versions without overwriting or pushing a conflicting edit.
                output = target.appending(path: UUID().uuidString)
                manifest.base = nil
                manifest.form.selectedAccountIDs = []
                manifest.status = .device
            }
            if source.split(separator: "|").last != destination.split(separator: "|").last {
                // Upload receipts are scoped to the original workspace.
                manifest.receipts = nil
            }
            try JSONEncoder().encode(manifest).write(to: original.appending(path: "draft.json"), options: .atomic)
            try files.moveItem(at: original, to: output)
        }
    }

    func eraseAll(ownerScope: String) throws {
        let directory = ownerDirectory(ownerScope)
        if files.fileExists(atPath: directory.path) { try files.removeItem(at: directory) }
    }

    func delete(ownerScope: String, id: UUID) throws {
        let directory = ownerDirectory(ownerScope).appending(path: id.uuidString)
        if files.fileExists(atPath: directory.path) {
            try files.removeItem(at: directory)
        }
    }

    private func readManifest(in directory: URL) throws -> Manifest {
        let data = try Data(contentsOf: directory.appending(path: "draft.json"))
        return try JSONDecoder().decode(Manifest.self, from: data)
    }

    private func ownerDirectory(_ scope: String) -> URL {
        let hash = SHA256.hash(data: Data(scope.utf8)).map { String(format: "%02x", $0) }.joined()
        return root.appending(path: hash, directoryHint: .isDirectory)
    }
}
