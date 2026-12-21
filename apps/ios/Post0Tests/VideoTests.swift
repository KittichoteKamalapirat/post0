import AVFoundation
import Foundation
import ImageIO
import UniformTypeIdentifiers
import XCTest
@testable import Post0

final class VideoTests: XCTestCase {
    func testImportsOrderedJPEGAlbumAndKeepsItUntilUploadLeaseEnds() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        defer { try? FileManager.default.removeItem(at: root) }
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        let drafts = root.appendingPathComponent("Drafts", isDirectory: true)
        let store = VideoStore(directoryURL: drafts)
        let urls: [URL] = try [128, 256].map { width in
            let context = try XCTUnwrap(CGContext(data: nil, width: width, height: 200, bitsPerComponent: 8,
                                                 bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                                 bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
            let url = root.appendingPathComponent("\(width).png")
            let writer = try XCTUnwrap(CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil))
            CGImageDestinationAddImage(writer, try XCTUnwrap(context.makeImage()), nil)
            XCTAssertTrue(CGImageDestinationFinalize(writer))
            return url
        }

        let album = try await store.importPhotos(at: urls)
        XCTAssertTrue(album.isPhoto)
        XCTAssertEqual(album.files.map(\.width), [128, 256])
        for file in album.fileURLs {
            let source = try XCTUnwrap(CGImageSourceCreateWithURL(file as CFURL, nil))
            XCTAssertEqual(CGImageSourceGetType(source) as String?, UTType.jpeg.identifier)
        }
        let single = try album.replacingPhotoURLs([album.fileURLs[1]])
        XCTAssertEqual(single.photoCount, 1)
        XCTAssertEqual(single.pixelWidth, 256)
        XCTAssertLessThan(single.byteCount, album.byteCount)
        let restored = try await store.importPhotos(at: single.fileURLs)
        XCTAssertEqual(try Data(contentsOf: restored.fileURL), try Data(contentsOf: single.fileURL))
        let lease = try await store.acquireLease(for: single)
        let discarded = try await store.discard(single)
        XCTAssertFalse(discarded)
        let removed = try await store.cleanupAbandoned(keeping: [])
        XCTAssertEqual(removed, 1)
        XCTAssertTrue(album.fileURLs.allSatisfy { FileManager.default.fileExists(atPath: $0.path) })
        try await store.releaseLease(lease)
        XCTAssertFalse(FileManager.default.fileExists(atPath: album.fileURL.deletingLastPathComponent().path))

        do {
            _ = try await store.importPhotos(at: [urls[0], root.appendingPathComponent("missing.jpg")])
            XCTFail("A partial album must not be imported")
        } catch VideoImportError.invalidPhoto {}
        XCTAssertTrue(try FileManager.default.contentsOfDirectory(atPath: drafts.path).isEmpty)
    }

    func testImportsRealVideo() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)

        let video = try await store.importFile(at: fixture.video)

        let cover = await video.coverImage(at: 33, size: 128)
        XCTAssertNotNil(cover)
        XCTAssertNotEqual(video.fileURL, fixture.video)
        XCTAssertEqual(video.fileURL.deletingLastPathComponent(), fixture.drafts)
        XCTAssertTrue(FileManager.default.fileExists(atPath: video.fileURL.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: fixture.video.path))
        XCTAssertGreaterThan(video.byteCount, 0)
        XCTAssertGreaterThan(video.durationSeconds, 0)
        XCTAssertEqual(video.pixelWidth, 120)
        XCTAssertEqual(video.pixelHeight, 160)
    }

    func testConvertsQuickTimeMovieToMP4() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let mov = fixture.root.appendingPathComponent("IMG_0001.MOV")
        try await VideoFixture.writeVideo(to: mov, fileType: .mov)

        let video = try await store.importFile(at: mov)

        XCTAssertEqual(video.fileURL.pathExtension, "mp4")
        XCTAssertEqual(video.fileURL.deletingLastPathComponent(), fixture.drafts)
        XCTAssertEqual(video.pixelWidth, 120)
        XCTAssertEqual(video.pixelHeight, 160)
        let header = try XCTUnwrap(FileHandle(forReadingFrom: video.fileURL).read(upToCount: 12))
        XCTAssertEqual(String(decoding: header[4..<8], as: UTF8.self), "ftyp")
        XCTAssertTrue(FileManager.default.fileExists(atPath: mov.path))
    }

    func testRewritesQuickTimeFileNamedMP4() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let misnamed = fixture.root.appendingPathComponent("00248E28.mp4")
        try await VideoFixture.writeVideo(to: misnamed, fileType: .mov)
        let sourceHeader = try XCTUnwrap(FileHandle(forReadingFrom: misnamed).read(upToCount: 12))
        XCTAssertEqual(String(decoding: sourceHeader[8..<12], as: UTF8.self), "qt  ")

        let video = try await store.importFile(at: misnamed)

        let header = try XCTUnwrap(FileHandle(forReadingFrom: video.fileURL).read(upToCount: 12))
        XCTAssertEqual(String(decoding: header[4..<8], as: UTF8.self), "ftyp")
        XCTAssertNotEqual(String(decoding: header[8..<12], as: UTF8.self), "qt  ")
        XCTAssertEqual(video.pixelWidth, 120)
        XCTAssertEqual(video.pixelHeight, 160)
    }

    func testRejectsNonVideoFiles() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let text = fixture.root.appendingPathComponent("notes.txt")
        try Data("not a video".utf8).write(to: text)
        await assertVideoError(.unsupportedFormat) {
            try await store.importFile(at: text)
        }

        let fake = fixture.root.appendingPathComponent("fake.mp4")
        try Data("not an MP4".utf8).write(to: fake)
        await assertVideoError(.invalidMP4Container) {
            try await store.importFile(at: fake)
        }
        XCTAssertTrue((try FileManager.default.contentsOfDirectory(atPath: fixture.drafts.path)).isEmpty)
    }

    func testRejectsEmptyTracklessFile() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let noTrack = fixture.root.appendingPathComponent("no-track.mp4")
        try await writeTracklessMP4(to: noTrack)

        await assertVideoError(.emptyFile) {
            try await store.importFile(at: noTrack)
        }
    }

    func testRejectsOversizeVideo() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(
            directoryURL: fixture.drafts,
            policy: VideoImportPolicy(maximumBytes: 100)
        )

        await assertVideoError(.exceedsMVPSizeLimit(maximumBytes: 100)) {
            try await store.importFile(at: fixture.video)
        }
        XCTAssertFalse(FileManager.default.fileExists(atPath: fixture.drafts.path))
    }

    func testConsumesPickerStaging() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let incoming = fixture.drafts.appendingPathComponent("Incoming", isDirectory: true)
        try FileManager.default.createDirectory(at: incoming, withIntermediateDirectories: true)
        let staged = incoming.appendingPathComponent("picked.mp4")
        try FileManager.default.copyItem(at: fixture.video, to: staged)
        let store = VideoStore(directoryURL: fixture.drafts)

        let video = try await store.importPickedVideo(PickedVideoFile(fileURL: staged))

        XCTAssertFalse(FileManager.default.fileExists(atPath: staged.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: video.fileURL.path))
    }

    func testReplacement() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let original = try await store.importFile(at: fixture.video)
        let bad = fixture.root.appendingPathComponent("bad.mp4")
        try Data("bad".utf8).write(to: bad)

        await assertVideoError(.invalidMP4Container) {
            try await store.replace(current: original, with: bad)
        }
        XCTAssertTrue(FileManager.default.fileExists(atPath: original.fileURL.path))

        let replacement = try await store.replace(current: original, with: fixture.video)
        XCTAssertNotEqual(replacement.id, original.id)
        XCTAssertFalse(FileManager.default.fileExists(atPath: original.fileURL.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: replacement.fileURL.path))
    }

    func testCleanup() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let retained = try await store.importFile(at: fixture.video)
        let abandoned = try await store.importFile(at: fixture.video)
        let unrelated = fixture.drafts.appendingPathComponent("notes.txt")
        try Data("keep".utf8).write(to: unrelated)

        let removed = try await store.cleanupAbandoned(keeping: [retained.id])

        XCTAssertEqual(removed, 1)
        XCTAssertTrue(FileManager.default.fileExists(atPath: retained.fileURL.path))
        XCTAssertFalse(FileManager.default.fileExists(atPath: abandoned.fileURL.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: unrelated.path))
        let secondPass = try await store.cleanupAbandoned(keeping: [retained.id])
        XCTAssertEqual(secondPass, 0)
    }

    func testCleanupRemovesInterruptedPickerStagingAfterCutoff() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let incoming = fixture.drafts.appendingPathComponent("Incoming", isDirectory: true)
        try FileManager.default.createDirectory(at: incoming, withIntermediateDirectories: true)
        let old = incoming.appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
        let recent = incoming.appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
        try FileManager.default.copyItem(at: fixture.video, to: old)
        try FileManager.default.copyItem(at: fixture.video, to: recent)
        try FileManager.default.setAttributes(
            [.modificationDate: Date(timeIntervalSince1970: 1_000)],
            ofItemAtPath: old.path
        )
        let store = VideoStore(directoryURL: fixture.drafts)

        let removed = try await store.cleanupAbandoned(
            keeping: [],
            incomingOlderThan: Date(timeIntervalSince1970: 2_000)
        )

        XCTAssertEqual(removed, 1)
        XCTAssertFalse(FileManager.default.fileExists(atPath: old.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: recent.path))
    }

    func testLeaseProtectsFile() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let store = VideoStore(directoryURL: fixture.drafts)
        let original = try await store.importFile(at: fixture.video)
        let lease = try await store.acquireLease(for: original)
        let replacement = try await store.replace(current: original, with: fixture.video)

        XCTAssertTrue(FileManager.default.fileExists(atPath: original.fileURL.path))
        let removed = try await store.cleanupAbandoned(keeping: [replacement.id])
        XCTAssertEqual(removed, 0)
        try await store.releaseLease(lease)
        XCTAssertFalse(FileManager.default.fileExists(atPath: original.fileURL.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: replacement.fileURL.path))
    }

    private func assertVideoError(
        _ expected: VideoImportError,
        file: StaticString = #filePath,
        line: UInt = #line,
        operation: () async throws -> LocalVideo
    ) async {
        do {
            _ = try await operation()
            XCTFail("Expected \(expected)", file: file, line: line)
        } catch let error as VideoImportError {
            XCTAssertEqual(error, expected, file: file, line: line)
        } catch {
            XCTFail("Unexpected error: \(error)", file: file, line: line)
        }
    }
}

private func writeTracklessMP4(to url: URL) async throws {
    let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
    guard writer.startWriting() else { throw writer.error ?? FixtureError.writerFailed }
    writer.startSession(atSourceTime: .zero)
    writer.endSession(atSourceTime: CMTime(seconds: 1, preferredTimescale: 600))
    await writer.finishWriting()
    guard writer.status == .completed else {
        throw writer.error ?? FixtureError.writerFailed
    }
}

struct VideoFixture {
    let root: URL
    let video: URL
    let drafts: URL

    init() async throws {
        root = FileManager.default.temporaryDirectory
            .appendingPathComponent("Post0VideoTests-\(UUID().uuidString)", isDirectory: true)
        video = root.appendingPathComponent("source.mp4")
        drafts = root.appendingPathComponent("Drafts", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        try await Self.writeVideo(to: video, fileType: .mp4)
    }

    func remove() {
        try? FileManager.default.removeItem(at: root)
    }

    static func writeVideo(to url: URL, fileType: AVFileType) async throws {
        let writer = try AVAssetWriter(outputURL: url, fileType: fileType)
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: 160,
            AVVideoHeightKey: 120
        ])
        input.expectsMediaDataInRealTime = false
        input.transform = CGAffineTransform(rotationAngle: .pi / 2)
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(
            assetWriterInput: input,
            sourcePixelBufferAttributes: [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
                kCVPixelBufferWidthKey as String: 160,
                kCVPixelBufferHeightKey as String: 120
            ]
        )
        writer.add(input)
        guard writer.startWriting() else { throw writer.error ?? FixtureError.writerFailed }
        writer.startSession(atSourceTime: .zero)
        guard let pool = adaptor.pixelBufferPool else { throw FixtureError.writerFailed }
        for frame in 0..<2 {
            var optionalBuffer: CVPixelBuffer?
            guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &optionalBuffer) == kCVReturnSuccess,
                  let buffer = optionalBuffer else { throw FixtureError.writerFailed }
            CVPixelBufferLockBaseAddress(buffer, [])
            if let address = CVPixelBufferGetBaseAddress(buffer) {
                memset(address, 0, CVPixelBufferGetDataSize(buffer))
            }
            CVPixelBufferUnlockBaseAddress(buffer, [])
            guard input.isReadyForMoreMediaData,
                  adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: 30)) else {
                throw writer.error ?? FixtureError.writerFailed
            }
        }
        input.markAsFinished()
        await writer.finishWriting()
        guard writer.status == .completed else {
            throw writer.error ?? FixtureError.writerFailed
        }
    }
}

private enum FixtureError: Error {
    case writerFailed
}
