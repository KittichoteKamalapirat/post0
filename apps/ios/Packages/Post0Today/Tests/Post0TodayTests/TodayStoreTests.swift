import XCTest
@testable import Post0Today

final class TodayStoreTests: XCTestCase {
    private var directory: URL!
    private var store: TodayStore!

    override func setUpWithError() throws {
        directory = FileManager.default.temporaryDirectory.appendingPathComponent("Post0TodayTests-\(UUID().uuidString)")
        store = TodayStore(directory: directory.appendingPathComponent("Today"))
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: directory)
    }

    func testASnapshotRoundTrips() throws {
        let snapshot = Fixtures.threePosts()
        XCTAssertTrue(try store.save(snapshot))
        XCTAssertEqual(store.load(), snapshot)
    }

    func testSavingTheSamePostsLeavesTheFileAlone() throws {
        var snapshot = Fixtures.threePosts()
        // The app's loaded days end a millisecond before midnight, which no Double holds exactly.
        snapshot.coveredUntil = snapshot.coveredUntil.addingTimeInterval(-0.001)
        XCTAssertTrue(try store.save(snapshot))
        XCTAssertFalse(try store.save(snapshot))
    }

    func testTheSamePostsOverMoreDaysAreSaved() throws {
        try store.save(Fixtures.threePosts())
        var longer = Fixtures.threePosts()
        longer.coveredUntil = longer.coveredUntil.addingTimeInterval(86_400)
        XCTAssertTrue(try store.save(longer))
        XCTAssertEqual(store.load()?.coveredUntil, longer.coveredUntil)
    }

    func testAChangedPostIsSaved() throws {
        try store.save(Fixtures.threePosts())
        XCTAssertTrue(try store.save(Fixtures.threePosts(confirmed: false)))
        XCTAssertEqual(store.load()?.entries.first?.outcome, .pending)
    }

    func testMissingBrokenOrNewerFilesLoadAsNothing() throws {
        XCTAssertNil(store.load())
        try FileManager.default.createDirectory(at: store.directory, withIntermediateDirectories: true)
        try Data("not json".utf8).write(to: store.directory.appendingPathComponent("snapshot.json"))
        XCTAssertNil(store.load())
        var newer = Fixtures.threePosts()
        newer.version = TodaySnapshot.currentVersion + 1
        try store.save(newer)
        XCTAssertNil(store.load())
    }

    func testTheSnapshotHoldsOnlyWhatTheWidgetDraws() throws {
        try store.save(Fixtures.threePosts())
        let data = try Data(contentsOf: store.directory.appendingPathComponent("snapshot.json"))
        let root = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(Set(root.keys), ["version", "coveredUntil", "entries"])
        let entry = try XCTUnwrap((root["entries"] as? [[String: Any]])?.first)
        XCTAssertTrue(Set(entry.keys).isSubset(of: ["postID", "channelID", "platform", "publishTime", "title", "outcome", "thumbnail"]))
    }

    func testThumbnailNamesFollowTheAddress() {
        let a = URL(string: "https://cdn.example.com/a.jpg")!
        let b = URL(string: "https://cdn.example.com/b.jpg")!
        XCTAssertEqual(TodayStore.thumbnailName(for: a), TodayStore.thumbnailName(for: a))
        XCTAssertNotEqual(TodayStore.thumbnailName(for: a), TodayStore.thumbnailName(for: b))
        XCTAssertTrue(TodayStore.thumbnailName(for: a).hasSuffix(".jpg"))
    }

    func testUnusedThumbnailsAreRemoved() throws {
        try store.writeThumbnail(Data([1]), named: "keep.jpg")
        try store.writeThumbnail(Data([2]), named: "drop.jpg")
        XCTAssertTrue(store.hasThumbnail(named: "drop.jpg"))
        store.removeThumbnails(except: ["keep.jpg"])
        XCTAssertTrue(store.hasThumbnail(named: "keep.jpg"))
        XCTAssertFalse(store.hasThumbnail(named: "drop.jpg"))
    }

    func testClearRemovesTheSnapshotAndEveryThumbnail() throws {
        try store.save(Fixtures.threePosts())
        try store.writeThumbnail(Data([1]), named: "a.jpg")
        XCTAssertTrue(store.clear())
        XCTAssertNil(store.load())
        XCTAssertFalse(store.hasThumbnail(named: "a.jpg"))
        XCTAssertFalse(store.clear(), "nothing left to remove")
    }
}
