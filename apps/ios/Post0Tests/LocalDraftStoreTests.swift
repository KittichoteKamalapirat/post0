import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import XCTest
@testable import Post0

final class LocalDraftStoreTests: XCTestCase {
    private let root = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    private let owner = "creator|studio"

    func testCachedDraftFollowsWebVersionAndRespectsDeletionAndReadOnlyState() {
        let cached = LocalDraft(id: UUID(), text: "First", updatedAt: .now, photoCount: 0,
                                hasVideo: false, selectedAccountIDs: [], syncStatus: .synced,
                                base: DraftReference(id: "shared", version: "1"))
        let updated = LocalDraft(id: UUID(), text: "Edited", updatedAt: .now, photoCount: 0,
                                 hasVideo: false, selectedAccountIDs: [], syncStatus: .webOnly,
                                 base: DraftReference(id: "shared", version: "2"))
        XCTAssertEqual(cached.refreshed(in: [updated]), updated)
        XCTAssertNil(cached.refreshed(in: []))
        var pending = cached
        pending.syncStatus = .pending
        XCTAssertEqual(pending.refreshed(in: [updated, pending]), pending)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: root)
        super.tearDown()
    }

    func testGuestDraftFollowsClaimAndMergeWithoutOverwritingExistingDraft() async throws {
        let store = LocalDraftStore(root: root)
        let draft = try await store.save(ownerScope: "guest|temporary", form: ComposerFormState(text: "Guest"), video: nil)
        try await store.save(ownerScope: owner, id: draft.id, form: ComposerFormState(text: "Member"), video: nil)
        try await store.moveDrafts(from: "guest|temporary", to: "creator|temporary")
        try await store.moveDrafts(from: "creator|temporary", to: owner)
        try await store.moveDrafts(from: "creator|temporary", to: owner)
        let saved = try await store.list(ownerScope: owner)
        let original = try await store.list(ownerScope: "guest|temporary")
        XCTAssertTrue(original.isEmpty)
        XCTAssertEqual(saved.map(\.text).sorted(), ["Guest", "Member"])
        XCTAssertEqual(saved.first(where: { $0.id == draft.id })?.text, "Member")
    }

    func testAccountDeletionOnlyClearsMatchingDraftDirectory() async throws {
        let store = LocalDraftStore(root: root)
        let other = "other|studio"
        for scope in [owner, other] {
            try await store.save(ownerScope: scope, form: ComposerFormState(text: "Private"), video: nil)
        }
        try await store.eraseAll(ownerScope: owner)
        try await store.eraseAll(ownerScope: owner)
        let remaining = try await store.list(ownerScope: owner)
        let untouched = try await store.list(ownerScope: other)
        XCTAssertTrue(remaining.isEmpty)
        XCTAssertEqual(untouched.count, 1)
    }

    func testIncompleteDraftSurvivesRelaunchEditAndDeletion() async throws {
        var form = ComposerFormState(text: "Half-written caption")
        let first = try await LocalDraftStore(root: root).save(ownerScope: owner, form: form, video: nil)
        let store = LocalDraftStore(root: root)
        let videos = VideoStore(directoryURL: root.appending(path: "media"))
        let restored = try await store.restore(ownerScope: owner, id: first.id, videos: videos)
        XCTAssertEqual(restored.form, form)
        XCTAssertNil(restored.video)

        form.text = "Final caption"
        try await store.save(ownerScope: owner, id: first.id, form: form, video: nil)
        let rows = try await store.list(ownerScope: owner)
        XCTAssertEqual(rows.map(\.text), ["Final caption"])
        XCTAssertEqual(rows.first?.id, first.id)
        try await store.delete(ownerScope: owner, id: first.id)
        let remaining = try await store.list(ownerScope: owner)
        XCTAssertTrue(remaining.isEmpty)
    }

    func testDifferentUsersAndWorkspacesCannotOpenOrDeleteDraft() async throws {
        let store = LocalDraftStore(root: root)
        let saved = try await store.save(ownerScope: owner, form: .init(text: "Private"), video: nil)
        for scope in ["creator|other", "other|studio"] {
            let listed = try await store.list(ownerScope: scope)
            XCTAssertTrue(listed.isEmpty)
            do {
                _ = try await store.restore(ownerScope: scope, id: saved.id, videos: VideoStore())
                XCTFail("A different account opened a draft")
            } catch let error as CocoaError {
                XCTAssertEqual(error.code, .fileReadNoSuchFile)
            }
            try await store.delete(ownerScope: scope, id: saved.id)
        }
        let rows = try await store.list(ownerScope: owner)
        XCTAssertEqual(rows.map(\.text), ["Private"])
    }

    func testVideoAndAccountSettingsSurviveCleanupAndFailedEdit() async throws {
        let fixture = try await VideoFixture()
        defer { fixture.remove() }
        let videos = VideoStore(directoryURL: fixture.drafts)
        let video = try await videos.importFile(at: fixture.video)
        var form = ComposerFormState(text: "Tuesday drills")
        form.coverMilliseconds = 25
        form.selectedAccountIDs = [try AccountID("tiktok"), try AccountID("youtube")]
        form.tiktokPrivacy = .mutualFollowFriends
        form.tiktokAllowComments = false
        form.tiktokAIGenerated = true
        form.youtubeVisibility = .unlisted
        form.youtubeMadeForKids = true
        let store = LocalDraftStore(root: root)
        let saved = try await store.save(ownerScope: owner, form: form, video: video)
        XCTAssertTrue(saved.hasVideo)
        XCTAssertTrue(saved.hasLocalCover)
        _ = try await videos.cleanupAbandoned(keeping: [])
        do {
            try await store.save(ownerScope: owner, id: saved.id, form: .init(text: "Broken"), video: video)
            XCTFail("Saving an unavailable video should fail")
        } catch is CocoaError {}

        let restored = try await store.restore(ownerScope: owner, id: saved.id, videos: videos)
        XCTAssertEqual(restored.form, form)
        let copy = try XCTUnwrap(restored.video)
        XCTAssertNotEqual(copy.id, video.id)
        try await store.delete(ownerScope: owner, id: saved.id)
        XCTAssertEqual(try Data(contentsOf: copy.fileURL), try Data(contentsOf: fixture.video))
        let lease = try await videos.acquireLease(for: copy)
        try await videos.releaseLease(lease)
    }

    func testPhotoOrderSurvivesCleanupAndReopening() async throws {
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        let urls = try [64, 96].map { width in
            let url = root.appending(path: "\(width).jpg")
            let context = try XCTUnwrap(CGContext(data: nil, width: width, height: 64, bitsPerComponent: 8,
                                                  bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                                  bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
            let image = try XCTUnwrap(context.makeImage())
            let output = try XCTUnwrap(CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil))
            CGImageDestinationAddImage(output, image, nil)
            XCTAssertTrue(CGImageDestinationFinalize(output))
            return url
        }
        let videos = VideoStore(directoryURL: root.appending(path: "media"))
        let imported = try await videos.importPhotos(at: urls)
        let reversed = try imported.replacingPhotoURLs(Array(imported.fileURLs.reversed()))
        let store = LocalDraftStore(root: root)
        let saved = try await store.save(ownerScope: owner, form: .init(), video: reversed)
        XCTAssertEqual(saved.photoCount, 2)
        XCTAssertFalse(saved.hasVideo)
        _ = try await videos.cleanupAbandoned(keeping: [])
        let restored = try await store.restore(ownerScope: owner, id: saved.id, videos: videos)
        let copy = try XCTUnwrap(restored.video)
        XCTAssertEqual(try copy.fileURLs.map { try Data(contentsOf: $0) },
                       try urls.reversed().map { try Data(contentsOf: $0) })
    }
}

extension LocalDraftStoreTests {
    func testEvictingStaleCacheNeverDeletesANewerPendingEdit() async throws {
        let store = LocalDraftStore(root: root)
        let cached = try await store.save(ownerScope: owner, form: .init(text: "Published elsewhere"),
                                          video: nil, base: DraftReference(id: "shared", version: "v1"), status: .synced)
        let edit = try await store.save(ownerScope: owner, id: cached.id, form: .init(text: "Offline edits"),
                                        video: nil, base: cached.base, status: .pending)
        try await store.evict(ownerScope: owner, cached: cached)
        let drafts = try await store.list(ownerScope: owner)
        XCTAssertEqual(drafts, [edit])
    }

    func testDelayedAcknowledgementCannotReplaceANewerOfflineEdit() async throws {
        let store = LocalDraftStore(root: root)
        let saved = try await store.save(ownerScope: owner, form: .init(text: "First"), video: nil, status: .pending)
        let updated = try await store.save(ownerScope: owner, id: saved.id, form: .init(text: "Edited"), video: nil, status: .pending)
        let server = SharedDraft(id: saved.id.uuidString, version: "v1", updatedAt: "2026-12-12T09:00:00Z",
                                 text: "First", media: [], destinations: [], editable: true)
        do {
            try await store.acknowledge(ownerScope: owner, draft: saved, remote: server)
            XCTFail("Stale acknowledgment overwrote a pending edit.")
        } catch DraftSyncError.stale {}
        let reopened = try await LocalDraftStore(root: root).list(ownerScope: owner)
        XCTAssertEqual(reopened.first?.text, updated.text)
        XCTAssertEqual(reopened.first?.syncStatus, .pending)
        XCTAssertNil(reopened.first?.base)
    }
}
