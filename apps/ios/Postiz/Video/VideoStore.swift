import AVFoundation
import CoreTransferable
import Foundation
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

enum VideoImportError: LocalizedError, Equatable {
    case missingFile
    case unsupportedFormat
    case invalidMP4Container
    case emptyFile
    case exceedsMVPSizeLimit(maximumBytes: Int64)
    case missingVideoTrack
    case invalidDuration
    case invalidDimensions
    case fileOperationFailed
    case videoNotOwned
    case invalidLease

    var errorDescription: String? {
        switch self {
        case .missingFile: "The selected video is no longer available. Please select it again."
        case .unsupportedFormat: "This video format is not supported. Choose a different video."
        case .invalidMP4Container: "This file is not a valid MP4 video."
        case .emptyFile: "The selected video is empty."
        case .exceedsMVPSizeLimit: "This video exceeds the current upload size limit."
        case .missingVideoTrack: "This file does not contain a video track."
        case .invalidDuration: "The video's duration could not be read."
        case .invalidDimensions: "The video's dimensions could not be read."
        case .fileOperationFailed: "The video could not be saved. Please try again."
        case .videoNotOwned: "This video is not in the app's drafts."
        case .invalidLease: "The video upload lease is no longer valid."
        }
    }
}

struct VideoImportPolicy: Sendable {
    static let defaultMVPMaximumBytes: Int64 = 200 * 1_024 * 1_024

    let maximumBytes: Int64

    init(maximumBytes: Int64 = Self.defaultMVPMaximumBytes) {
        precondition(maximumBytes > 0)
        self.maximumBytes = maximumBytes
    }
}

enum VideoStoragePaths {
    static var draftsDirectory: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Postiz/VideoDrafts", isDirectory: true)
    }
}

struct PickedVideoFile: Transferable {
    let fileURL: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .movie) { received in
            let stagingDirectory = VideoStoragePaths.draftsDirectory
                .appendingPathComponent("Incoming", isDirectory: true)
            let maximumBytes = VideoImportPolicy.defaultMVPMaximumBytes
            do {
                guard let sourceSize = try received.file.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                      sourceSize > 0 else {
                    throw VideoImportError.emptyFile
                }
                guard Int64(sourceSize) <= maximumBytes else {
                    throw VideoImportError.exceedsMVPSizeLimit(maximumBytes: maximumBytes)
                }
                try FileManager.default.createDirectory(
                    at: stagingDirectory,
                    withIntermediateDirectories: true
                )
                let sourceExtension = received.file.pathExtension.lowercased()
                let suffix = sourceExtension.isEmpty ? "movie" : sourceExtension
                let copy = stagingDirectory
                    .appendingPathComponent(UUID().uuidString)
                    .appendingPathExtension(suffix)
                guard FileManager.default.createFile(atPath: copy.path, contents: nil) else {
                    throw VideoImportError.fileOperationFailed
                }
                do {
                    let input = try FileHandle(forReadingFrom: received.file)
                    defer { try? input.close() }
                    let output = try FileHandle(forWritingTo: copy)
                    defer { try? output.close() }
                    var copied: Int64 = 0
                    while let chunk = try input.read(upToCount: 256 * 1_024), !chunk.isEmpty {
                        copied += Int64(chunk.count)
                        guard copied <= maximumBytes else {
                            throw VideoImportError.exceedsMVPSizeLimit(maximumBytes: maximumBytes)
                        }
                        try output.write(contentsOf: chunk)
                    }
                    guard copied == Int64(sourceSize) else { throw VideoImportError.fileOperationFailed }
                } catch {
                    try? FileManager.default.removeItem(at: copy)
                    throw error
                }
                return PickedVideoFile(fileURL: copy)
            } catch let error as VideoImportError {
                throw error
            } catch {
                throw VideoImportError.fileOperationFailed
            }
        }
    }
}

struct VideoLease: Hashable, Sendable {
    let videoID: VideoID
    fileprivate let token: UUID
}

actor VideoStore {
    let directoryURL: URL
    let policy: VideoImportPolicy

    private var leases: [VideoID: Set<UUID>] = [:]
    private var pendingDiscard: Set<VideoID> = []
    private var importsInProgress: Set<URL> = []

    init(
        directoryURL: URL = VideoStoragePaths.draftsDirectory,
        policy: VideoImportPolicy = VideoImportPolicy()
    ) {
        self.directoryURL = directoryURL.standardizedFileURL
        self.policy = policy
    }

    func importFile(at sourceURL: URL) async throws -> LocalVideo {
        guard sourceURL.isFileURL else { throw VideoImportError.unsupportedFormat }
        try validateSize(at: sourceURL)

        let id = try VideoID(UUID().uuidString)
        let destination = directoryURL.appendingPathComponent(id.rawValue).appendingPathExtension("mp4")
        importsInProgress.insert(destination)
        defer { importsInProgress.remove(destination) }
        do {
            if sourceURL.pathExtension.lowercased() == "mp4" {
                do {
                    try FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
                    try FileManager.default.copyItem(at: sourceURL, to: destination)
                } catch {
                    throw VideoImportError.fileOperationFailed
                }
            } else {
                try await convertToMP4(from: sourceURL, to: destination)
            }
            return try await inspect(destination, id: id)
        } catch {
            try? FileManager.default.removeItem(at: destination)
            throw error
        }
    }

    func importPickedVideo(_ picked: PickedVideoFile) async throws -> LocalVideo {
        guard isInsideIncoming(picked.fileURL) else { throw VideoImportError.videoNotOwned }
        defer { try? FileManager.default.removeItem(at: picked.fileURL) }
        return try await importFile(at: picked.fileURL)
    }

    func importPickerItem(_ item: PhotosPickerItem) async throws -> LocalVideo {
        guard let picked = try await item.loadTransferable(type: PickedVideoFile.self) else {
            throw VideoImportError.missingFile
        }
        return try await importPickedVideo(picked)
    }

    func replace(current: LocalVideo?, with sourceURL: URL) async throws -> LocalVideo {
        let replacement = try await importFile(at: sourceURL)
        if let current {
            do {
                _ = try discard(current)
            } catch {
                _ = try? discard(replacement)
                throw error
            }
        }
        return replacement
    }

    func acquireLease(for video: LocalVideo) throws -> VideoLease {
        guard isOwned(video) else { throw VideoImportError.videoNotOwned }
        guard FileManager.default.fileExists(atPath: video.fileURL.path),
              !pendingDiscard.contains(video.id) else {
            throw VideoImportError.missingFile
        }
        let token = UUID()
        leases[video.id, default: []].insert(token)
        return VideoLease(videoID: video.id, token: token)
    }

    func releaseLease(_ lease: VideoLease) throws {
        guard leases[lease.videoID]?.remove(lease.token) != nil else {
            throw VideoImportError.invalidLease
        }
        if leases[lease.videoID]?.isEmpty == true {
            leases.removeValue(forKey: lease.videoID)
            if pendingDiscard.contains(lease.videoID) {
                try removeOwnedFile(id: lease.videoID)
                pendingDiscard.remove(lease.videoID)
            }
        }
    }

    @discardableResult
    func discard(_ video: LocalVideo) throws -> Bool {
        guard isOwned(video) else { throw VideoImportError.videoNotOwned }
        if leases[video.id]?.isEmpty == false {
            pendingDiscard.insert(video.id)
            return false
        }
        try removeOwnedFile(id: video.id)
        return true
    }

    @discardableResult
    func cleanupAbandoned(
        keeping ids: Set<VideoID>,
        incomingOlderThan cutoff: Date = Date().addingTimeInterval(-86_400)
    ) throws -> Int {
        guard FileManager.default.fileExists(atPath: directoryURL.path) else { return 0 }
        let files: [URL]
        do {
            files = try FileManager.default.contentsOfDirectory(
                at: directoryURL,
                includingPropertiesForKeys: nil,
                options: [.skipsHiddenFiles]
            )
        } catch {
            throw VideoImportError.fileOperationFailed
        }
        var removed = 0
        for file in files where file.pathExtension.lowercased() == "mp4" {
            let name = file.deletingPathExtension().lastPathComponent
            guard let uuid = UUID(uuidString: name), uuid.uuidString == name,
                  let id = try? VideoID(name),
                  !ids.contains(id),
                  leases[id]?.isEmpty != false,
                  !importsInProgress.contains(file),
                  file.standardizedFileURL.deletingLastPathComponent() == directoryURL else {
                continue
            }
            do {
                try FileManager.default.removeItem(at: file)
                pendingDiscard.remove(id)
                removed += 1
            } catch {
                throw VideoImportError.fileOperationFailed
            }
        }
        let incoming = directoryURL.appendingPathComponent("Incoming", isDirectory: true)
        if FileManager.default.fileExists(atPath: incoming.path) {
            let stagedFiles: [URL]
            do {
                stagedFiles = try FileManager.default.contentsOfDirectory(
                    at: incoming,
                    includingPropertiesForKeys: [.contentModificationDateKey],
                    options: [.skipsHiddenFiles]
                )
            } catch {
                throw VideoImportError.fileOperationFailed
            }
            for file in stagedFiles {
                guard UUID(uuidString: file.deletingPathExtension().lastPathComponent) != nil,
                      file.standardizedFileURL.deletingLastPathComponent() == incoming,
                      let modified = try? file.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
                      modified < cutoff else {
                    continue
                }
                do {
                    try FileManager.default.removeItem(at: file)
                    removed += 1
                } catch {
                    throw VideoImportError.fileOperationFailed
                }
            }
        }
        return removed
    }

    private func inspect(_ url: URL, id: VideoID) async throws -> LocalVideo {
        let byteCount = try validateSize(at: url)
        try validateMP4Container(at: url)
        let asset = AVURLAsset(url: url)
        let tracks: [AVAssetTrack]
        let duration: Double
        do {
            tracks = try await asset.loadTracks(withMediaType: .video)
            duration = try await asset.load(.duration).seconds
        } catch {
            throw VideoImportError.invalidMP4Container
        }
        guard let track = tracks.first else { throw VideoImportError.missingVideoTrack }
        guard duration.isFinite, duration > 0 else { throw VideoImportError.invalidDuration }

        let size: CGSize
        let transform: CGAffineTransform
        do {
            size = try await track.load(.naturalSize)
            transform = try await track.load(.preferredTransform)
        } catch {
            throw VideoImportError.invalidDimensions
        }
        let transformed = CGRect(origin: .zero, size: size).applying(transform)
        let width = abs(transformed.width)
        let height = abs(transformed.height)
        guard width.isFinite, height.isFinite,
              width > 0, height > 0,
              width < Double(Int.max), height < Double(Int.max) else {
            throw VideoImportError.invalidDimensions
        }
        return try LocalVideo(
            id: id,
            fileURL: url,
            byteCount: byteCount,
            durationSeconds: duration,
            pixelWidth: Int(ceil(width)),
            pixelHeight: Int(ceil(height))
        )
    }

    private func convertToMP4(from sourceURL: URL, to destination: URL) async throws {
        do {
            try FileManager.default.createDirectory(at: directoryURL, withIntermediateDirectories: true)
        } catch {
            throw VideoImportError.fileOperationFailed
        }
        let asset = AVURLAsset(url: sourceURL)
        for preset in [AVAssetExportPresetPassthrough, AVAssetExportPresetHighestQuality] {
            try? FileManager.default.removeItem(at: destination)
            guard let session = AVAssetExportSession(asset: asset, presetName: preset) else { continue }
            session.outputURL = destination
            session.outputFileType = .mp4
            session.shouldOptimizeForNetworkUse = true
            await session.export()
            if session.status == .completed { return }
        }
        throw VideoImportError.unsupportedFormat
    }

    @discardableResult
    private func validateSize(at url: URL) throws -> Int64 {
        guard let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize else {
            throw VideoImportError.missingFile
        }
        let count = Int64(size)
        guard count > 0 else { throw VideoImportError.emptyFile }
        guard count <= policy.maximumBytes else {
            throw VideoImportError.exceedsMVPSizeLimit(maximumBytes: policy.maximumBytes)
        }
        return count
    }

    private func validateMP4Container(at url: URL) throws {
        let header: Data
        do {
            let handle = try FileHandle(forReadingFrom: url)
            defer { try? handle.close() }
            header = try handle.read(upToCount: 64) ?? Data()
        } catch {
            throw VideoImportError.invalidMP4Container
        }
        guard header.count >= 16,
              header[4..<8].elementsEqual("ftyp".utf8) else {
            throw VideoImportError.invalidMP4Container
        }
        let boxSize = header[0..<4].reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
        guard boxSize >= 16 else { throw VideoImportError.invalidMP4Container }
        let acceptedBrands: Set<String> = ["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V "]
        let brand = String(bytes: header[8..<12], encoding: .ascii)
        guard let brand, acceptedBrands.contains(brand) else {
            throw VideoImportError.invalidMP4Container
        }
    }

    private func isOwned(_ video: LocalVideo) -> Bool {
        guard let uuid = UUID(uuidString: video.id.rawValue),
              uuid.uuidString == video.id.rawValue else { return false }
        let expected = directoryURL
            .appendingPathComponent(video.id.rawValue)
            .appendingPathExtension("mp4")
        return video.fileURL.standardizedFileURL == expected
    }

    private func isInsideIncoming(_ url: URL) -> Bool {
        url.isFileURL &&
            url.standardizedFileURL.deletingLastPathComponent() == directoryURL
                .appendingPathComponent("Incoming", isDirectory: true)
                .standardizedFileURL
    }

    private func removeOwnedFile(id: VideoID) throws {
        let file = directoryURL.appendingPathComponent(id.rawValue).appendingPathExtension("mp4")
        guard FileManager.default.fileExists(atPath: file.path) else { return }
        do {
            try FileManager.default.removeItem(at: file)
        } catch {
            throw VideoImportError.fileOperationFailed
        }
    }
}
