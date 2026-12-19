import XCTest
@testable import Post0Today

final class TodayLayoutTests: XCTestCase {
    private func at(_ text: String) -> Date { Fixtures.at(text) }

    private func plan(_ snapshot: TodaySnapshot, _ time: String) -> TodayPlan {
        TodayPlan(snapshot: snapshot, at: at(time), calendar: Fixtures.london)
    }

    /// The prototype's "Six posts": six today, five tomorrow.
    private var sixPosts: TodaySnapshot {
        let today = ["08:00", "09:00", "11:00", "12:30", "16:00", "19:00"]
        let tomorrow = ["08:30", "12:00", "18:00", "20:00", "21:00"]
        return Fixtures.snapshot(
            today.enumerated().map { index, time in
                Fixtures.entry("t\(index)", at("2026-12-18 \(time)"), outcome: index < 4 ? .published : .pending)
            } + tomorrow.enumerated().map { index, time in
                Fixtures.entry("n\(index)", at("2026-12-19 \(time)"))
            }
        )
    }

    private func ids(_ rows: [TodayPlan.Row]) -> [String] { rows.map(\.post.id) }

    // MARK: Fit

    func testFitStartsAtTheNextPostSoOldPostsNeverPushItOut() {
        let plan = plan(sixPosts, "2026-12-18 14:00")
        XCTAssertEqual(ids(TodayPlan.fit(plan.today, limit: 3)), ["t3", "t4", "t5"])
        XCTAssertEqual(ids(TodayPlan.fit(plan.today, limit: 4)), ["t2", "t3", "t4", "t5"])
        XCTAssertEqual(ids(TodayPlan.fit(plan.today, limit: 2)), ["t4", "t5"])
    }

    func testFitBacksUpOnlyEnoughToFillTheRows() {
        let pending = Fixtures.snapshot(["08:00", "09:00", "11:00", "12:30", "16:00", "19:00"].enumerated().map { index, time in
            Fixtures.entry("t\(index)", at("2026-12-18 \(time)"))
        })
        let plan = plan(pending, "2026-12-18 10:00")
        XCTAssertEqual(plan.today.map(\.state).prefix(3), [.unconfirmed, .unconfirmed, .next])
        XCTAssertEqual(ids(TodayPlan.fit(plan.today, limit: 3)), ["t2", "t3", "t4"])
        XCTAssertEqual(ids(TodayPlan.fit(plan.today, limit: 5)), ["t1", "t2", "t3", "t4", "t5"])
    }

    func testFitWithNothingToComeKeepsTheLastOnes() {
        let plan = plan(sixPosts, "2026-12-18 23:00")
        XCTAssertEqual(ids(TodayPlan.fit(plan.today, limit: 3)), ["t3", "t4", "t5"])
        XCTAssertEqual(ids(TodayPlan.fit([], limit: 3)), [])
    }

    // MARK: Small

    func testSmallDayListShowsOneLargerPostWhenOneIsLeft() throws {
        let snapshot = Fixtures.threePosts()
        guard case let .single(section) = plan(snapshot, "2026-12-18 14:00").dayList(.small) else { return XCTFail() }
        XCTAssertEqual(section.day, .today)
        XCTAssertEqual(ids(section.rows), ["noodles"])
        XCTAssertEqual(section.status, .none)
    }

    func testSmallDayListShowsTwoUpcomingPostsAndHowManyMore() {
        guard case let .rows(section) = plan(sixPosts, "2026-12-18 10:00").dayList(.small) else { return XCTFail() }
        XCTAssertEqual(ids(section.rows), ["t4", "t5"])
        XCTAssertEqual(section.status, .none)

        let many = Fixtures.snapshot((0..<5).map { Fixtures.entry("p\($0)", at("2026-12-18 \(10 + $0):00")) })
        guard case let .rows(crowded) = plan(many, "2026-12-18 09:00").dayList(.small) else { return XCTFail() }
        XCTAssertEqual(ids(crowded.rows), ["p0", "p1"])
        XCTAssertEqual(crowded.status, .more(3))
    }

    func testSmallDayListTellsAboutAFailureInsteadOfTheCount() {
        let many = Fixtures.snapshot(
            [Fixtures.entry("bad", at("2026-12-18 08:00"), outcome: .failed)]
                + (0..<4).map { Fixtures.entry("p\($0)", at("2026-12-18 \(12 + $0):00")) }
        )
        guard case let .rows(section) = plan(many, "2026-12-18 09:00").dayList(.small) else { return XCTFail() }
        XCTAssertEqual(section.status, .failed(1))
        XCTAssertEqual(ids(section.rows), ["p0", "p1"])
    }

    func testSmallDayListShowsTomorrowOnceTodayIsOver() {
        guard case let .rows(section) = plan(Fixtures.threePosts(), "2026-12-18 20:00").dayList(.small) else { return XCTFail() }
        XCTAssertEqual(section.day, .tomorrow)
        XCTAssertEqual(ids(section.rows), ["pesto", "veg"])
    }

    // MARK: Medium

    func testMediumDayListShowsThreeRowsFromTheNextPostWithProgress() {
        guard case let .rows(section) = plan(sixPosts, "2026-12-18 14:00").dayList(.medium) else { return XCTFail() }
        XCTAssertEqual(ids(section.rows), ["t3", "t4", "t5"])
        XCTAssertEqual(section.status, .progress(posted: 4, total: 6))
        XCTAssertEqual(section.link, .day(year: 2026, month: 12, day: 18))
    }

    func testMediumDayListCountsTomorrowsPostsWhenTheyDoNotFit() {
        guard case let .rows(section) = plan(sixPosts, "2026-12-18 23:00").dayList(.medium) else { return XCTFail() }
        XCTAssertEqual(section.day, .tomorrow)
        XCTAssertEqual(ids(section.rows), ["n0", "n1", "n2"])
        XCTAssertEqual(section.status, .count(5))
    }

    func testMediumDayListSaysTodaysDoneOnlyWhenEverythingIsConfirmed() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .published),
            Fixtures.entry("b", at("2026-12-19 08:00")),
        ])
        guard case let .rows(done) = plan(snapshot, "2026-12-18 12:00").dayList(.medium) else { return XCTFail() }
        XCTAssertEqual(done.status, .done)

        let unconfirmed = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .published),
            Fixtures.entry("c", at("2026-12-18 10:00")),
            Fixtures.entry("b", at("2026-12-19 08:00")),
        ])
        guard case let .rows(waiting) = plan(unconfirmed, "2026-12-18 12:00").dayList(.medium) else { return XCTFail() }
        XCTAssertEqual(waiting.status, .none)
    }

    // MARK: Large

    func testLargeShowsFourOfTodayAndTheRestOfSevenFromTomorrow() {
        guard case let .sections(today, tomorrow) = plan(sixPosts, "2026-12-18 14:00").dayList(.large) else { return XCTFail() }
        XCTAssertEqual(ids(today.rows), ["t2", "t3", "t4", "t5"])
        XCTAssertEqual(today.status, .progress(posted: 4, total: 6))
        XCTAssertEqual(ids(tomorrow.rows), ["n0", "n1", "n2"])
        XCTAssertEqual(tomorrow.status, .more(2))
        XCTAssertEqual(today.rows.count + tomorrow.rows.count, 7)
    }

    func testLargeGivesTomorrowAllSevenRowsWhenTodayIsEmpty() {
        let tomorrowOnly = Fixtures.snapshot((0..<9).map { Fixtures.entry("n\($0)", at("2026-12-19 \(String(format: "%02d", 8 + $0)):00")) })
        guard case let .sections(today, tomorrow) = plan(tomorrowOnly, "2026-12-18 09:00").dayList(.large) else { return XCTFail() }
        XCTAssertTrue(today.rows.isEmpty)
        XCTAssertEqual(today.status, .none)
        XCTAssertEqual(tomorrow.rows.count, 7)
        XCTAssertEqual(tomorrow.status, .more(2))
    }

    func testLargeShowsAFailureInTodaysHeader() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .failed),
            Fixtures.entry("b", at("2026-12-18 19:00")),
        ])
        guard case let .sections(today, _) = plan(snapshot, "2026-12-18 12:00").dayList(.large) else { return XCTFail() }
        XCTAssertEqual(today.status, .failed(1))
        XCTAssertEqual(today.rows.map(\.state), [.failed, .next])
    }

    func testLargeCountsNothingWhileAPostIsUnconfirmed() {
        guard case let .sections(today, _) = plan(Fixtures.threePosts(confirmed: false), "2026-12-18 10:00").dayList(.large) else { return XCTFail() }
        XCTAssertEqual(today.status, .none)
    }

    func testLargeIsEmptyOnlyWhenBothDaysAre() {
        guard case let .empty(empty) = plan(Fixtures.snapshot([]), "2026-12-18 09:00").dayList(.large) else { return XCTFail() }
        XCTAssertEqual(empty.title, .nothingToday)
        XCTAssertEqual(empty.detail, .addPost)
    }

    // MARK: Next post

    func testNextPostLeadsWithTheNextPostAndTheDaysNote() {
        guard case let .post(day, row, status, link) = plan(Fixtures.threePosts(), "2026-12-18 14:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(day, .today)
        XCTAssertEqual(row.post.id, "noodles")
        XCTAssertEqual(status, .progress(posted: 2, total: 3))
        XCTAssertEqual(link, .post(id: "noodles"))
    }

    func testNextPostMovesToTomorrowAfterTheLastPost() {
        guard case let .post(day, row, _, _) = plan(Fixtures.threePosts(), "2026-12-18 22:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(day, .tomorrow)
        XCTAssertEqual(row.post.id, "pesto")
    }

    func testNextPostCarriesAFailureNote() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .failed),
            Fixtures.entry("b", at("2026-12-18 19:00")),
        ])
        guard case let .post(_, row, status, _) = plan(snapshot, "2026-12-18 12:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(row.post.id, "b")
        XCTAssertEqual(status, .failed(1))
    }

    func testEmptyWidgetsLinkToTheirDay() {
        guard case let .empty(waiting) = plan(Fixtures.snapshot([]), "2026-12-18 19:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(waiting.link, .day(year: 2026, month: 12, day: 19))
        guard case let .empty(today) = plan(Fixtures.snapshot([]), "2026-12-18 09:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(today.link, .day(year: 2026, month: 12, day: 18))
    }
}
