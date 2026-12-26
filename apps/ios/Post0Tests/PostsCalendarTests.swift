import XCTest
@testable import Post0

final class PostsCalendarTests: XCTestCase {
    private func calendar(_ zone: String) -> Calendar {
        var value = Calendar(identifier: .gregorian)
        value.locale = Locale(identifier: "en_US")
        value.firstWeekday = 2
        value.timeZone = TimeZone(identifier: zone)!
        return value
    }

    private func date(_ iso: String) -> Date { ISO8601DateFormatter().date(from: iso)! }

    func testBangkokBuddhistDeviceUsesGregorianMonthsAtLocalMidnight() {
        var device = Calendar(identifier: .buddhist)
        device.locale = Locale(identifier: "en_TH@calendar=buddhist")
        device.timeZone = TimeZone(identifier: "Asia/Bangkok")!
        device.firstWeekday = 2
        let display = PostsMonth.displayCalendar(from: device)
        let today = date("2026-12-14T00:00:00Z")
        let december = PostsMonth(containing: today, calendar: display)
        XCTAssertEqual(december.title(), "December 2026")
        XCTAssertEqual(december.interval.end, date("2026-12-31T17:00:00Z"))
        XCTAssertEqual(december.leadingSpaces, 1)
        let january = PostsMonth(containing: december.interval.end, calendar: display)
        XCTAssertEqual(january.title(), "January 2027")
    }

    private func row(_ iso: String, status: PublicationStatus? = nil) throws -> PublicationRow {
        let time = date(iso)
        return PublicationRow(
            id: try PostID(iso),
            channel: PublicationChannel(id: try AccountID("test"), name: "Test", platform: .supported(.youtube), picture: nil),
            preview: "Test", publishTime: time, status: status ?? .pending(scheduledFor: time), isRecurring: false
        )
    }

    func testItemsGroupPostsSavedTogetherAtTheSameTime() throws {
        func post(_ id: String, _ iso: String, batch: String?) throws -> PublicationRow {
            var value = try row(iso)
            value = PublicationRow(id: try PostID(id), channel: value.channel, preview: value.preview, publishTime: value.publishTime,
                                   status: value.status, isRecurring: false, batch: batch)
            return value
        }
        let a = try post("a", "2026-12-23T05:00:00Z", batch: "x")
        let b = try post("b", "2026-12-23T05:00:00Z", batch: "x")
        let later = try post("c", "2026-12-23T09:00:00Z", batch: "x")
        let alone = try post("d", "2026-12-23T05:00:00Z", batch: nil)
        let posts = [a, alone, b, later]
        XCTAssertEqual(PostsMonth.items(in: posts, grouped: true).map { $0.map(\.id.rawValue) }, [["a", "b"], ["d"], ["c"]])
        XCTAssertEqual(PostsMonth.items(in: posts, grouped: false).count, 4)
    }

    func testBangkokMonthHasMondayFirstAndExcludesMidnightOfTheNextMonth() throws {
        let month = PostsMonth(containing: date("2024-02-16T12:00:00Z"), calendar: calendar("Asia/Bangkok"))
        XCTAssertEqual(month.weekdays, ["M", "T", "W", "T", "F", "S", "S"])
        XCTAssertEqual(month.leadingSpaces, 3)
        XCTAssertEqual(month.days.count, 29)
        XCTAssertEqual(month.days.first, date("2024-01-31T17:00:00Z"))
        let first = try row("2024-01-31T17:00:00Z")
        let last = try row("2024-02-29T16:59:59Z")
        let agenda = month.agenda([first, last, try row("2024-02-29T17:00:00Z")])
        XCTAssertEqual(agenda.count, 2)
        XCTAssertEqual(agenda[month.days[0]], [first])
        XCTAssertEqual(agenda[month.days[28]], [last])
    }

    func testSpringClockChangeKeepsBothPostsOnTheSameLocalDayAndOrdersThem() throws {
        let month = PostsMonth(containing: date("2026-03-08T06:00:00Z"), calendar: calendar("America/New_York"))
        let before = try row("2026-03-08T06:30:00Z")
        let after = try row("2026-03-08T07:30:00Z")
        XCTAssertEqual(month.agenda([after, before])[month.days[7]], [before, after])
        XCTAssertEqual(month.window.end, date("2026-04-01T04:00:00Z"))
    }

    func testCalendarAccessibilityCountsEachChannelPlatformOnce() throws {
        let first = try row("2026-03-08T06:30:00Z")
        let second = try row("2026-03-08T06:45:00Z", status: .failed)
        let other = PublicationRow(
            id: try PostID("ig01"),
            channel: PublicationChannel(id: try AccountID("ig"), name: "Court", platform: .supported(.instagram), picture: nil),
            preview: "Match point", publishTime: second.publishTime, status: .published, isRecurring: false
        )
        XCTAssertEqual(PostsMonth.platforms(in: [first, second, other]), [.supported(.youtube), .supported(.instagram)])
        XCTAssertTrue(PostsMonth.platforms(in: []).isEmpty)
    }

    func testPartialMonthOfHistoryRequiresLoadingTheFullMonth() {
        let now = date("2026-12-12T05:00:00Z")
        let calendar = calendar("Asia/Bangkok")
        let recent = PublicationSnapshot(window: .recent(around: now), observedAt: now,
                                         rows: [], omittedInvalidRowCount: 0)
        XCTAssertTrue(PostsMonth(containing: now, calendar: calendar).covered(by: recent))
        XCTAssertFalse(PostsMonth(containing: date("2027-01-06T00:00:00Z"), calendar: calendar).covered(by: recent))
        XCTAssertFalse(PostsMonth(containing: date("2026-11-30T00:00:00Z"), calendar: calendar).covered(by: recent))
    }

    func testSixWeeksIncludeAdjacentDaysAndRespectLocalBoundaries() throws {
        let local = calendar("Asia/Bangkok")
        for stamp in ["2021-02-05T00:00:00Z", "2026-12-05T00:00:00Z", "2026-03-05T00:00:00Z"] {
            let month = PostsMonth(containing: date(stamp), calendar: local)
            XCTAssertEqual(month.visibleDays.count, 42)
            XCTAssertEqual(local.component(.weekday, from: month.gridWindow.start), local.firstWeekday)
            XCTAssertTrue(Set(month.days).isSubset(of: Set(month.visibleDays)))
        }
        let month = PostsMonth(containing: date("2026-12-05T00:00:00Z"), calendar: local)
        let previous = try row("2026-11-30T05:30:00Z")
        let next = try row("2027-01-03T04:00:00Z")
        let outside = try row("2027-01-10T17:00:00Z")
        let agenda = month.agenda([previous, next, outside], includingAdjacentDays: true)
        XCTAssertEqual(agenda.count, 2)
        XCTAssertEqual(agenda[month.gridWindow.start], [previous])
    }

    func testScheduledPostsShowSoonestFirst() throws {
        let scheduled = try row("2026-12-14T12:00:00Z")
        let later = try row("2026-12-16T12:00:00Z")
        let published = try row("2026-12-12T04:00:00Z", status: .published)
        let failed = try row("2026-12-12T02:00:00Z", status: .failed)
        let rows = [later, scheduled, published, failed]
        XCTAssertEqual(PostsFilter.scheduled.publications(in: rows), [scheduled, later])
        XCTAssertEqual(PostsFilter.failed.publications(in: rows), [failed])
        XCTAssertEqual(PostsFilter.published.publications(in: rows), [published])
        XCTAssertEqual(PostsFilter.drafts.publications(in: rows), [])
    }

    func testWeekStartsOnTheFirstWeekdayAtLocalMidnight() {
        let week = PostsWeek(containing: date("2026-12-26T10:00:00Z"), calendar: calendar("Asia/Bangkok"))
        XCTAssertEqual(week.days.count, 7)
        XCTAssertEqual(week.start, date("2026-12-20T17:00:00Z"))
        XCTAssertEqual(week.days.last, date("2026-12-26T17:00:00Z"))
    }

    func testWeekAcrossTwoMonthsNamesBoth() {
        let week = PostsWeek(containing: date("2026-12-31T10:00:00Z"), calendar: calendar("Asia/Bangkok"))
        XCTAssertEqual(week.start, date("2026-12-27T17:00:00Z"))
        XCTAssertTrue(week.title().contains("Dec"))
        XCTAssertTrue(week.title().contains("Jan"))
    }

    func testEveryWeekOfAMonthIsInsideTheMonthGrid() {
        let display = calendar("America/New_York")
        let month = PostsMonth(containing: date("2026-03-15T12:00:00Z"), calendar: display)
        for day in month.days {
            let week = PostsWeek(containing: day, calendar: display)
            XCTAssertTrue(month.gridWindow.start <= week.start)
            XCTAssertTrue(week.days[6] < month.gridWindow.end)
        }
    }
}
