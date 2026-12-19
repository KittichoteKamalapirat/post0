import Post0Today
import UIKit
import XCTest
@testable import Post0

@MainActor
final class TodayWidgetSyncTests: XCTestCase {
    private var directory: URL!
    private var store: TodayStore!
    private var reloads = 0
    private let now = ISO8601DateFormatter().date(from: "2026-12-18T10:00:00Z")!
    private var utc: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }

    override func setUpWithError() throws {
        directory = FileManager.default.temporaryDirectory.appendingPathComponent("TodayWidgetSyncTests-\(UUID().uuidString)")
        store = TodayStore(directory: directory.appendingPathComponent("Today"))
        reloads = 0
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: directory)
    }

    private func sync() -> TodayWidgetSync {
        TodayWidgetSync(store: store, now: { [now] in now }, reload: { [unowned self] in reloads += 1 })
    }

    private func row(
        _ id: String,
        hoursFromNow: Double = 2,
        preview: String? = nil,
        platform: PublicationPlatform = .supported(.instagram),
        status: PublicationStatus = .published,
        channel: String = "ig",
        previewURL: URL? = nil
    ) throws -> PublicationRow {
        PublicationRow(
            id: try PostID(id),
            channel: PublicationChannel(id: try AccountID(channel), name: channel, platform: platform, picture: nil),
            preview: preview ?? "Caption \(id)",
            publishTime: now.addingTimeInterval(hoursFromNow * 3600),
            status: status,
            isRecurring: false,
            previewURL: previewURL
        )
    }

    private func snapshot(_ rows: [PublicationRow]) -> PublicationSnapshot {
        PublicationSnapshot(window: .recent(around: now), observedAt: now, rows: rows, omittedInvalidRowCount: 0)
    }

    private func writePicture() throws -> URL {
        let picture = directory.appendingPathComponent("big.png")
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let size = CGSize(width: 2000, height: 1000)
        let image = UIGraphicsImageRenderer(size: size).image { context in
            UIColor.orange.setFill()
            context.fill(CGRect(origin: .zero, size: size))
        }
        try image.pngData()!.write(to: picture)
        return picture
    }

    // MARK: Mapping

    func testOnlyTheServersWordCountsAsPublishedOrFailed() {
        XCTAssertEqual(TodayWidgetSync.outcome(of: .published), .published)
        XCTAssertEqual(TodayWidgetSync.outcome(of: .failed), .failed)
        XCTAssertEqual(TodayWidgetSync.outcome(of: .pending(scheduledFor: now)), .pending)
        XCTAssertEqual(TodayWidgetSync.outcome(of: .processing), .pending)
        XCTAssertEqual(TodayWidgetSync.outcome(of: .unknown(.recurringProjection)), .pending)
    }

    func testEveryProviderHasAWidgetPlatform() {
        for provider in Provider.allCases {
            XCTAssertNotEqual(TodayWidgetSync.platform(of: .supported(provider)), .other, provider.rawValue)
        }
        XCTAssertEqual(TodayWidgetSync.platform(of: .other(label: "Mastodon")), .other)
    }

    func testCaptionsBecomeOneLineAndAnEmptyCaptionHasNoTitle() throws {
        XCTAssertEqual(TodayWidgetSync.title(of: try row("1", preview: "Miso rice bowl\n\nin   10 minutes ")), "Miso rice bowl in 10 minutes")
        XCTAssertEqual(TodayWidgetSync.title(of: try row("abc", preview: "Post abc")), "")
        XCTAssertEqual(TodayWidgetSync.title(of: try row("abc", preview: "Post abc is here")), "Post abc is here")
    }

    func testRowsBeforeTodayAreLeftOut() throws {
        var calendar = utc
        calendar.timeZone = TimeZone(identifier: "Asia/Tokyo")!
        // 19:00 in Tokyo on the 18th. Today there starts at 15:00 UTC on the 17th.
        let rows = try [
            row("yesterday", hoursFromNow: -20), row("today-early", hoursFromNow: -4), row("soon", hoursFromNow: 2),
            row("day3", hoursFromNow: 24 * 3), row("day4", hoursFromNow: 24 * 4),
        ]
        let kept = TodayWidgetSync.rows(in: snapshot(rows), now: now, calendar: calendar)
        XCTAssertEqual(kept.map(\.id.rawValue), ["today-early", "soon", "day3", "day4"])
    }

    // MARK: Files

    func testALoadedHistoryIsWrittenOnceAndWidgetsAreToldOnlyWhenItChanged() async throws {
        let sync = sync()
        let rows = [try row("a"), try row("b", platform: .supported(.tiktok), status: .failed, channel: "tt")]
        sync.historyDidChange(.loaded(snapshot(rows)))
        await sync.settle()
        let written = try XCTUnwrap(store.load())
        XCTAssertEqual(written.entries.map(\.postID), ["a", "b"])
        XCTAssertEqual(written.entries.map(\.outcome), [.published, .failed])
        XCTAssertEqual(written.entries.map(\.platform), [.instagram, .tiktok])
        XCTAssertEqual(reloads, 1)

        sync.historyDidChange(.loaded(snapshot(rows)))
        await sync.settle()
        XCTAssertEqual(reloads, 1, "nothing changed, so the widgets are not asked to redraw")

        sync.historyDidChange(.loaded(snapshot([try row("a", status: .failed)])))
        await sync.settle()
        XCTAssertEqual(store.load()?.entries.map(\.outcome), [.failed])
        XCTAssertEqual(reloads, 2)
    }

    func testStatesWithoutNewPostsKeepWhatTheWidgetsHave() async throws {
        let sync = sync()
        let loaded = snapshot([try row("a")])
        sync.historyDidChange(.loaded(loaded))
        await sync.settle()
        sync.historyDidChange(.loading(previous: loaded))
        sync.historyDidChange(.failed(previous: loaded))
        sync.historyDidChange(.idle)
        XCTAssertEqual(store.load()?.entries.map(\.postID), ["a"])
        XCTAssertEqual(reloads, 1)
    }

    func testSigningOutClearsTheSnapshotAndThePicturesAndReloadsOnce() async throws {
        let sync = sync()
        try store.writeThumbnail(Data([1]), named: "x.jpg")
        sync.historyDidChange(.loaded(snapshot([try row("a")])))
        await sync.settle()
        reloads = 0
        sync.clear()
        XCTAssertNil(store.load())
        XCTAssertFalse(store.hasThumbnail(named: "x.jpg"))
        XCTAssertEqual(reloads, 1)
        sync.clear()
        XCTAssertEqual(reloads, 1, "already empty")
    }

    func testSigningOutDuringADownloadLeavesNothingBehind() async throws {
        let picture = try writePicture()
        let sync = sync()
        sync.historyDidChange(.loaded(snapshot([try row("a", previewURL: picture)])))
        XCTAssertNotNil(store.load(), "the posts are written before the picture arrives")
        XCTAssertEqual(reloads, 1)
        await Task.yield()
        sync.clear()
        try await Task.sleep(for: .milliseconds(500))
        XCTAssertNil(store.load())
        XCTAssertFalse(store.hasThumbnail(named: TodayStore.thumbnailName(for: picture)))
    }

    func testGoingToTheBackgroundWritesAgainAndAlwaysReloads() async throws {
        let sync = sync()
        let loaded = snapshot([try row("a")])
        sync.historyDidChange(.loaded(loaded))
        await sync.settle()
        sync.appDidEnterBackground(.loaded(loaded))
        await sync.settle()
        XCTAssertEqual(reloads, 2)
        sync.appDidEnterBackground(.idle)
        await sync.settle()
        XCTAssertEqual(reloads, 2, "without posts there is nothing to write")
    }

    func testPicturesAreDownscaledStoredByAddressAndPrunedWhenNoLongerUsed() async throws {
        let picture = try writePicture()
        let sync = sync()
        sync.historyDidChange(.loaded(snapshot([try row("a", previewURL: picture)])))
        await sync.settle()
        let name = try XCTUnwrap(store.load()?.entries.first?.thumbnail)
        XCTAssertEqual(name, TodayStore.thumbnailName(for: picture))
        let stored = try XCTUnwrap(UIImage(contentsOfFile: store.thumbnailURL(named: name).path))
        XCTAssertLessThanOrEqual(max(stored.size.width * stored.scale, stored.size.height * stored.scale), 480)
        XCTAssertGreaterThan(stored.size.width, 100)

        sync.historyDidChange(.loaded(snapshot([try row("a")])))
        await sync.settle()
        XCTAssertNil(store.load()?.entries.first?.thumbnail)
        XCTAssertFalse(store.hasThumbnail(named: name))
    }

    func testNoAppGroupMeansNothingIsWritten() async throws {
        let sync = TodayWidgetSync(store: nil, reload: { [unowned self] in reloads += 1 })
        sync.historyDidChange(.loaded(snapshot([try row("a")])))
        sync.historyDidChange(.idle)
        await sync.settle()
        XCTAssertEqual(reloads, 0)
    }

    func testTheWidgetFolderNeverHoldsCredentials() async throws {
        let sync = sync()
        sync.historyDidChange(.loaded(snapshot([try row("a")])))
        await sync.settle()
        let text = try String(contentsOf: store.directory.appendingPathComponent("snapshot.json"), encoding: .utf8).lowercased()
        for forbidden in ["token", "cookie", "password", "session", "secret", "authorization", "email"] {
            XCTAssertFalse(text.contains(forbidden), forbidden)
        }
    }
}

@MainActor
final class TodayLinkRoutingTests: XCTestCase {
    private func model() throws -> AppModel {
        AppModel(configuration: try SessionConfiguration(frontendBaseURL: URL(string: "https://app.example.com")!,
                                                         apiBaseURL: URL(string: "https://app.example.com/api")!))
    }

    func testAWidgetTapIsKeptForTheScreenAndNeverTreatedAsAProviderCallback() async throws {
        let model = try model()
        let link = TodayLink.post(id: "post 1")
        await model.handleOpenURL(link.url)
        XCTAssertEqual(model.todayLink, link)
        XCTAssertNil(model.errorMessage, "a widget link is not a callback, so it cannot fail like one")
        model.consumeTodayLink()
        XCTAssertNil(model.todayLink)
    }

    func testADayLinkIsKeptToo() async throws {
        let model = try model()
        let link = TodayLink.day(year: 2026, month: 12, day: 19)
        await model.handleOpenURL(link.url)
        XCTAssertEqual(model.todayLink, link)
    }

    func testOtherAddressesStillGoToTheCallbackHandler() async throws {
        let model = try model()
        await model.handleOpenURL(URL(string: "post0://integrations/callback?x=1")!)
        XCTAssertNil(model.todayLink)
    }

    func testSigningOutDropsALinkThatWasWaiting() async throws {
        let model = try model()
        await model.handleOpenURL(TodayLink.post(id: "a").url)
        await model.signOut()
        XCTAssertNil(model.todayLink)
    }
}
