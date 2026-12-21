import AVFoundation
import CoreTransferable
import Foundation
import ImageIO
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

enum VideoImportError: LocalizedError, Equatable {
    case invalidSelection
    case invalidPhoto
    case photoTooLarge(slide: Int)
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
        case .invalidSelection: "Choose one video or up to \(LocalMedia.maxPhotos) photos."
        case .photoTooLarge(let slide): "Photo \(slide) is over 10 MB. Choose a smaller copy."
        case .invalidPhoto: "A photo could not be imported. Choose a different photo."
        case .missingFile: "Your media is no longer available. Please select it again."
        case .unsupportedFormat: "Choose an MP4 or MOV video."
        case .invalidMP4Container: "This file is not a valid MP4 video."
        case .emptyFile: "The selected video is empty."
        case .exceedsMVPSizeLimit(let maximumBytes): "Choose a video no larger than \(ByteCountFormatter.string(fromByteCount: maximumBytes, countStyle: .binary))."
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
    static let defaultMaximumBytes: Int64 = 1_024 * 1_024 * 1_024

    func validate(byteCount: Int64) throws {
        guard byteCount > 0 else { throw VideoImportError.emptyFile }
        guard byteCount <= maximumBytes else {
            throw VideoImportError.exceedsMVPSizeLimit(maximumBytes: maximumBytes)
        }
    }

    let maximumBytes: Int64

    init(maximumBytes: Int64 = Self.defaultMaximumBytes) {
        precondition(maximumBytes > 0)
        self.maximumBytes = maximumBytes
    }
}

enum VideoStoragePaths {
    static var draftsDirectory: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Post0/VideoDrafts", isDirectory: true)
    }
}

struct PickedVideoFile: Transferable {
    let fileURL: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .movie) { received in
            let stagingDirectory = VideoStoragePaths.draftsDirectory
                .appendingPathComponent("Incoming", isDirectory: true)
            let policy = VideoImportPolicy()
            do {
                guard let sourceSize = try received.file.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                      sourceSize > 0 else {
                    throw VideoImportError.emptyFile
                }
                try policy.validate(byteCount: Int64(sourceSize))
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
                        try policy.validate(byteCount: copied)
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
            // iPhone exports are often QuickTime-brand files named .mp4; those
            // are rewritten (passthrough, no re-encode) like a .mov
            if sourceURL.pathExtension.lowercased() == "mp4", !hasQuickTimeBrand(at: sourceURL) {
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

    func importPickerItems(_ items: [PhotosPickerItem]) async throws -> LocalMedia {
        if items.count == 1, let item = items.first,
           item.supportedContentTypes.contains(where: { $0.conforms(to: .movie) }) {
            return try await importPickerItem(item)
        }
        guard items.allSatisfy({ item in
            item.supportedContentTypes.contains { $0.conforms(to: .image) }
        }) else { throw VideoImportError.invalidSelection }
        return try await importAlbum(count: items.count) { index, destination in
            guard let data = try await items[index].loadTransferable(type: Data.self),
                  let source = CGImageSourceCreateWithData(data as CFData, nil) else {
                throw VideoImportError.invalidPhoto
            }
            try Self.writeJPEG(source, to: destination)
        }
    }

    func importPhotos(at urls: [URL]) async throws -> LocalMedia {
        try await importAlbum(count: urls.count) { index, destination in
            let url = urls[index]
            guard url.isFileURL, let source = CGImageSourceCreateWithURL(url as CFURL, nil) else {
                throw VideoImportError.invalidPhoto
            }
            if CGImageSourceGetType(source) as String? == UTType.jpeg.identifier {
                try FileManager.default.copyItem(at: url, to: destination)
            } else {
                try Self.writeJPEG(source, to: destination)
            }
        }
    }

    private func importAlbum(
        count: Int,
        write: (_ index: Int, _ destination: URL) async throws -> Void
    ) async throws -> LocalMedia {
        guard (1...LocalMedia.maxPhotos).contains(count) else { throw VideoImportError.invalidSelection }
        let id = try VideoID(UUID().uuidString)
        let album = directoryURL.appendingPathComponent(id.rawValue + ".photos", isDirectory: true)
        importsInProgress.insert(album)
        defer { importsInProgress.remove(album) }
        try FileManager.default.createDirectory(at: album, withIntermediateDirectories: true)
        var photos: [LocalMedia.File] = []
        do {
            for index in 0..<count {
                try Task.checkCancellation()
                let file = album.appendingPathComponent("\(index).jpg")
                try await write(index, file)
                try Task.checkCancellation()
                guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
                      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
                      let width = properties[kCGImagePropertyPixelWidth] as? Int,
                      let height = properties[kCGImagePropertyPixelHeight] as? Int,
                      let bytes = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize else { throw VideoImportError.invalidPhoto }
                guard Int64(bytes) <= LocalMedia.maxPhotoBytes else { throw VideoImportError.photoTooLarge(slide: index + 1) }
                let rotated = (5...8).contains(properties[kCGImagePropertyOrientation] as? Int ?? 1)
                photos.append(.init(url: file, byteCount: Int64(bytes), width: rotated ? height : width,
                                    height: rotated ? width : height))
            }
            return try LocalMedia(id: id, photos: photos)
        } catch {
            try? FileManager.default.removeItem(at: album)
            throw error
        }
    }

    private static func writeJPEG(_ source: CGImageSource, to file: URL) throws {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 1920
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let destination = CGImageDestinationCreateWithURL(file as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
            throw VideoImportError.invalidPhoto
        }
        CGImageDestinationAddImage(destination, image, [kCGImageDestinationLossyCompressionQuality: 0.92] as CFDictionary)
        guard CGImageDestinationFinalize(destination) else { throw VideoImportError.invalidPhoto }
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
        guard video.fileURLs.allSatisfy({ FileManager.default.fileExists(atPath: $0.path) }),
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
        for file in files where ["mp4", "photos"].contains(file.pathExtension.lowercased()) {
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
        try policy.validate(byteCount: count)
        return count
    }

    private func hasQuickTimeBrand(at url: URL) -> Bool {
        guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
        defer { try? handle.close() }
        guard let header = try? handle.read(upToCount: 12), header.count == 12 else { return false }
        return header[4..<8].elementsEqual("ftyp".utf8) && header[8..<12].elementsEqual("qt  ".utf8)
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
        if video.isPhoto {
            let album = directoryURL.appendingPathComponent(video.id.rawValue + ".photos", isDirectory: true)
            return video.fileURLs.allSatisfy { $0.standardizedFileURL.deletingLastPathComponent() == album }
        }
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
        for suffix in ["mp4", "photos"] {
            let file = directoryURL.appendingPathComponent(id.rawValue).appendingPathExtension(suffix)
            guard FileManager.default.fileExists(atPath: file.path) else { continue }
            do {
                try FileManager.default.removeItem(at: file)
            } catch {
                throw VideoImportError.fileOperationFailed
            }
        }
    }
}
