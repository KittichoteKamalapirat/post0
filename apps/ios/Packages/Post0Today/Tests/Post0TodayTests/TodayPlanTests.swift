import XCTest
@testable import Post0Today

final class TodayPlanTests: XCTestCase {
    private let london = Fixtures.london
    private func at(_ text: String, _ calendar: Calendar = Fixtures.london) -> Date { Fixtures.at(text, calendar) }
    private func plan(_ snapshot: TodaySnapshot?, _ text: String, _ calendar: Calendar = Fixtures.london) -> TodayPlan {
        TodayPlan(snapshot: snapshot, at: at(text, calendar), calendar: calendar)
    }

    // MARK: Noon, evening, midnight

    func testNoonLeadsWithTheNextPostAndCountsOnlyWhatIsConfirmed() throws {
        let plan = plan(Fixtures.threePosts(), "2026-12-18 14:00")
        XCTAssertEqual(plan.phase, .today)
        XCTAssertEqual(plan.lead?.post.title, "Chilli egg noodles")
        XCTAssertEqual(plan.today.map(\.state), [.published, .published, .next])
        XCTAssertEqual(plan.status, .progress(posted: 2, total: 3))
        XCTAssertEqual(plan.failedToday, 0)
    }

    func testEarlyMorningLeadsWithTheFirstPost() {
        let plan = plan(Fixtures.threePosts(confirmed: false), "2026-12-18 07:00")
        XCTAssertEqual(plan.today.map(\.state), [.next, .upcoming, .upcoming])
        XCTAssertEqual(plan.lead?.post.title, "Miso rice bowl")
        XCTAssertEqual(plan.status, .progress(posted: 0, total: 3))
    }

    func testAPostIsNoLongerUpcomingAtItsExactTime() {
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-18 09:00")), Fixtures.entry("b", at("2026-12-18 10:00"))])
        XCTAssertEqual(plan(snapshot, "2026-12-18 08:59:59").today.map(\.state), [.next, .upcoming])
        XCTAssertEqual(plan(snapshot, "2026-12-18 09:00:00").today.map(\.state), [.unconfirmed, .next])
    }

    func testEveningAfterTheLastPostShowsTomorrow() {
        let plan = plan(Fixtures.threePosts(), "2026-12-18 20:00")
        XCTAssertEqual(plan.phase, .tomorrow)
        XCTAssertEqual(plan.lead?.post.title, "Pesto pasta")
        XCTAssertEqual(plan.tomorrow.map(\.state), [.next, .upcoming])
        XCTAssertEqual(plan.today.map(\.state), [.published, .published, .unconfirmed])
        XCTAssertEqual(plan.status, .none, "the 19:00 post is not confirmed, so the day is not done and not counted")
    }

    func testTodaysDoneOnceEverythingWentOutAndTomorrowLeads() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .published),
            Fixtures.entry("b", at("2026-12-19 08:00")),
        ])
        let plan = plan(snapshot, "2026-12-18 10:00")
        XCTAssertEqual(plan.phase, .tomorrow)
        XCTAssertEqual(plan.status, .done)
    }

    func testMidnightMakesTomorrowToday() {
        let snapshot = Fixtures.threePosts()
        let before = plan(snapshot, "2026-12-18 23:59:59")
        XCTAssertEqual(before.phase, .tomorrow)
        let after = plan(snapshot, "2026-12-19 00:00:00")
        XCTAssertEqual(after.phase, .today)
        XCTAssertEqual(after.today.map(\.post.title), ["Pesto pasta", "Roast vegetables"])
        XCTAssertEqual(after.lead?.post.title, "Pesto pasta")
        XCTAssertTrue(after.tomorrow.isEmpty)
    }

    func testAFailedPostStaysInTheHeaderUntilMidnight() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .failed),
            Fixtures.entry("b", at("2026-12-19 08:00")),
        ])
        for time in ["2026-12-18 09:01", "2026-12-18 18:30", "2026-12-18 23:59:59"] {
            let plan = plan(snapshot, time)
            XCTAssertEqual(plan.failedToday, 1, time)
            XCTAssertEqual(plan.status, .failed(1), time)
            XCTAssertEqual(plan.phase, .tomorrow, time)
        }
        let midnight = plan(snapshot, "2026-12-19 00:00:00")
        XCTAssertEqual(midnight.failedToday, 0)
        XCTAssertEqual(midnight.status, .none)
    }

    // MARK: The 18:00 rule

    func testAnEmptyTodayWaitsUntilEveningThenShowsTomorrow() {
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-19 08:30"))])
        XCTAssertEqual(plan(snapshot, "2026-12-18 09:00").phase, .emptyToday)
        XCTAssertEqual(plan(snapshot, "2026-12-18 17:59:59").phase, .emptyToday)
        XCTAssertEqual(plan(snapshot, "2026-12-18 18:00:00").phase, .tomorrow)
        XCTAssertEqual(plan(snapshot, "2026-12-18 23:00").lead?.post.title, "Post a")
    }

    func testEmptyDaysNameTheNextPostOrAskForOne() {
        let tomorrowOnly = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-19 08:30"))])
        guard case let .empty(waiting) = plan(tomorrowOnly, "2026-12-18 09:00").dayList(.medium) else { return XCTFail() }
        XCTAssertEqual(waiting.title, .nothingToday)
        XCTAssertEqual(waiting.detail, .next(at("2026-12-19 08:30")))

        let nothing = Fixtures.snapshot([])
        XCTAssertEqual(plan(nothing, "2026-12-18 09:00").phase, .emptyToday)
        XCTAssertEqual(plan(nothing, "2026-12-18 19:00").phase, .emptyTomorrow)
        guard case let .empty(late) = plan(nothing, "2026-12-18 19:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(late.title, .nothingTomorrow)
        XCTAssertEqual(late.detail, .addPost)
    }

    func testNothingTomorrowAfterADoneDayKeepsTheDoneNote() {
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .published)])
        let plan = plan(snapshot, "2026-12-18 12:00")
        XCTAssertEqual(plan.phase, .emptyTomorrow)
        guard case let .empty(empty) = plan.dayList(.small) else { return XCTFail() }
        XCTAssertEqual(empty.detail, .status(.done))
    }

    func testNothingTomorrowAfterAFailureKeepsTheFailedNote() {
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .failed)])
        guard case let .empty(empty) = plan(snapshot, "2026-12-18 12:00").nextPost() else { return XCTFail() }
        XCTAssertEqual(empty.detail, .status(.failed(1)))
    }

    // MARK: Not proof

    func testAPostWhoseTimePassedIsNotPublishedUntilTheServerSaysSo() {
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-18 09:00")), Fixtures.entry("b", at("2026-12-18 20:00"))])
        let plan = plan(snapshot, "2026-12-18 12:00")
        XCTAssertEqual(plan.today.map(\.state), [.unconfirmed, .next])
        XCTAssertEqual(plan.postedToday, 0)
        XCTAssertEqual(plan.failedToday, 0)
        XCTAssertEqual(plan.status, .none, "the 09:00 post may well be out, so no count claims otherwise")
    }

    func testPastTheDaysItCoversTheSnapshotSaysNothing() {
        var snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-18 09:00"))])
        snapshot.coveredUntil = at("2026-12-20 00:00")
        XCTAssertEqual(plan(snapshot, "2026-12-19 23:59").phase, .emptyTomorrow)
        XCTAssertEqual(plan(snapshot, "2026-12-20 00:00").phase, .signedOut)
    }

    func testTomorrowLeadsOnlyWithAPostStillToCome() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", at("2026-12-18 09:00"), outcome: .published),
            Fixtures.entry("b", at("2026-12-19 08:00"), outcome: .failed),
            Fixtures.entry("c", at("2026-12-19 10:00")),
        ])
        XCTAssertEqual(plan(snapshot, "2026-12-18 12:00").lead?.post.id, "c")
        let failedOnly = Fixtures.snapshot(Array(snapshot.entries.prefix(2)))
        XCTAssertEqual(plan(failedOnly, "2026-12-18 12:00").phase, .emptyTomorrow)
    }

    func testTomorrowStartsAtItsRealMidnightWhereTheClocksSkipOne() {
        // In Beirut the clocks went from 00:00 to 01:00 on 29 March 2026, so the 30th must still start at 00:00.
        let calendar = Fixtures.beirut
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-03-30 00:30", calendar))])
        let plan = TodayPlan(snapshot: snapshot, at: at("2026-03-29 12:00", calendar), calendar: calendar)
        XCTAssertEqual(plan.startOfTomorrow, at("2026-03-30 00:00", calendar))
        XCTAssertTrue(plan.today.isEmpty)
        XCTAssertEqual(plan.tomorrow.map(\.id), ["a"])
    }

    // MARK: Several channels in one post

    func testChannelsSharingATimeAndContentAreOnePostWithYouTubeFirst() throws {
        let plan = plan(Fixtures.threePosts(), "2026-12-18 14:00")
        let post = try XCTUnwrap(plan.lead?.post)
        XCTAssertEqual(plan.today.count, 3)
        XCTAssertEqual(post.platforms, [.youtube, .instagram, .tiktok])
        XCTAssertEqual(post.id, "noodles")
    }

    func testPlatformsKeepFirstSeenOrderWithoutYouTube() {
        let time = at("2026-12-18 19:00")
        let entries = [
            Fixtures.entry("a", time, title: "Same", channel: "x", platform: .x),
            Fixtures.entry("b", time, title: "Same", channel: "ig", platform: .instagram),
            Fixtures.entry("c", time, title: "Same", channel: "ig2", platform: .instagram),
        ]
        XCTAssertEqual(TodayPost.grouping(entries).first?.platforms, [.x, .instagram])
    }

    func testAPartlyFailedPostIsFailed() {
        let time = at("2026-12-18 09:00")
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", time, title: "Same", channel: "ig", outcome: .published),
            Fixtures.entry("b", time, title: "Same", channel: "tt", platform: .tiktok, outcome: .failed),
        ])
        let plan = plan(snapshot, "2026-12-18 12:00")
        XCTAssertEqual(plan.today.map(\.state), [.failed])
        XCTAssertEqual(plan.failedToday, 1)
        XCTAssertEqual(plan.postedToday, 0)
    }

    func testAPartlyPublishedPostIsNotPublished() {
        let time = at("2026-12-18 09:00")
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("a", time, title: "Same", channel: "ig", outcome: .published),
            Fixtures.entry("b", time, title: "Same", channel: "tt", platform: .tiktok, outcome: .pending),
        ])
        XCTAssertEqual(plan(snapshot, "2026-12-18 12:00").today.map(\.state), [.unconfirmed])
        XCTAssertEqual(plan(snapshot, "2026-12-18 08:00").today.map(\.state), [.next])
    }

    func testTheSameChannelTwiceIsTwoPosts() {
        let time = at("2026-12-18 09:00")
        let entries = [Fixtures.entry("a", time, title: "Same"), Fixtures.entry("b", time, title: "Same")]
        XCTAssertEqual(TodayPost.grouping(entries).count, 2)
    }

    func testDifferentTextAtTheSameTimeIsTwoPosts() {
        let time = at("2026-12-18 09:00")
        let entries = [
            Fixtures.entry("a", time, title: "One", channel: "ig"),
            Fixtures.entry("b", time, title: "Two", channel: "tt", platform: .tiktok),
        ]
        XCTAssertEqual(TodayPost.grouping(entries).count, 2)
    }

    func testChannelsWithDifferentThumbnailsOfTheSamePostStillGroupAndKeepThePicture() {
        let time = at("2026-12-18 09:00")
        let entries = [
            Fixtures.entry("a", time, title: "Same", channel: "ig"),
            Fixtures.entry("b", time, title: "Same", channel: "tt", platform: .tiktok, thumbnail: "tt.jpg"),
            Fixtures.entry("c", time, title: "Same", channel: "x", platform: .x, thumbnail: "x.jpg"),
        ]
        let posts = TodayPost.grouping(entries)
        XCTAssertEqual(posts.count, 1)
        XCTAssertEqual(posts.first?.thumbnail, "tt.jpg")
    }

    // MARK: Time zones and daylight saving

    func testTheSameInstantIsADifferentDayInAnotherTimeZone() {
        // 02:00 UTC on 18 December is 11:00 in Tokyo and 18:00 on 17 December in Los Angeles.
        let instant = at("2026-12-18 02:00", Fixtures.calendar("UTC"))
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-12-18 20:00", Fixtures.tokyo))])
        let tokyo = TodayPlan(snapshot: snapshot, at: instant, calendar: Fixtures.tokyo)
        XCTAssertEqual(tokyo.phase, .today)
        XCTAssertEqual(tokyo.today.count, 1)
        let losAngeles = TodayPlan(snapshot: snapshot, at: instant, calendar: Fixtures.losAngeles)
        XCTAssertEqual(losAngeles.phase, .tomorrow)
        XCTAssertEqual(losAngeles.today.count, 0)
        XCTAssertEqual(losAngeles.tomorrow.count, 1)
    }

    func testTravellingChangesWhichPostsAreToday() {
        let post = Fixtures.entry("a", at("2026-12-18 08:00", Fixtures.tokyo))
        let snapshot = Fixtures.snapshot([post])
        let now = at("2026-12-17 20:00", Fixtures.tokyo)
        XCTAssertEqual(TodayPlan(snapshot: snapshot, at: now, calendar: Fixtures.tokyo).tomorrow.count, 1)
        // The same instant on a phone that moved to Los Angeles is still the morning of the 17th.
        let travelled = TodayPlan(snapshot: snapshot, at: now, calendar: Fixtures.losAngeles)
        XCTAssertEqual(travelled.today.count, 1)
    }

    func testTheShortDayOfSpringForwardIsStillOneDay() {
        let calendar = Fixtures.newYork
        // 8 March 2026: 02:00 does not exist, the day is 23 hours long.
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("early", at("2026-03-08 01:30", calendar)),
            Fixtures.entry("after", at("2026-03-08 03:30", calendar)),
            Fixtures.entry("next", at("2026-03-09 00:10", calendar)),
        ])
        let plan = TodayPlan(snapshot: snapshot, at: at("2026-03-08 03:00", calendar), calendar: calendar)
        XCTAssertEqual(plan.today.map(\.post.id), ["early", "after"])
        XCTAssertEqual(plan.tomorrow.map(\.post.id), ["next"])
        XCTAssertEqual(plan.lead?.post.id, "after")
        XCTAssertEqual(plan.startOfTomorrow.timeIntervalSince(plan.startOfToday), 23 * 3600)
    }

    func testTheLongDayOfFallBackHoldsBothOnePastOnes() {
        let calendar = Fixtures.newYork
        // 1 November 2026: 01:30 happens twice, the day is 25 hours long.
        let firstOnePast = Date(timeIntervalSince1970: at("2026-11-01 00:00", calendar).timeIntervalSince1970 + 90 * 60)
        let secondOnePast = firstOnePast.addingTimeInterval(3600)
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("first", firstOnePast, title: "First"),
            Fixtures.entry("second", secondOnePast, title: "Second"),
        ])
        let plan = TodayPlan(snapshot: snapshot, at: firstOnePast.addingTimeInterval(60), calendar: calendar)
        XCTAssertEqual(plan.today.map(\.post.id), ["first", "second"])
        XCTAssertEqual(plan.today.map(\.state), [.unconfirmed, .next])
        XCTAssertEqual(plan.startOfTomorrow.timeIntervalSince(plan.startOfToday), 25 * 3600)
    }

    func testEveningIsSixInTheEveningOnDaylightSavingDays() {
        let calendar = Fixtures.newYork
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", at("2026-03-09 08:00", calendar))])
        XCTAssertEqual(TodayPlan(snapshot: snapshot, at: at("2026-03-08 17:59", calendar), calendar: calendar).phase, .emptyToday)
        XCTAssertEqual(TodayPlan(snapshot: snapshot, at: at("2026-03-08 18:00", calendar), calendar: calendar).phase, .tomorrow)
    }

    func testADayThatStartsAfterMidnightStartsWhereTheCalendarSaysIt() {
        let calendar = Fixtures.beirut
        // Beirut skips 00:00 to 01:00 on 29 March 2026, so that day starts at 01:00.
        let start = calendar.startOfDay(for: at("2026-03-29 12:00", calendar))
        XCTAssertEqual(calendar.component(.hour, from: start), 1)
        let snapshot = Fixtures.snapshot([Fixtures.entry("a", start), Fixtures.entry("b", start.addingTimeInterval(-60))])
        let plan = TodayPlan(snapshot: snapshot, at: start.addingTimeInterval(30), calendar: calendar)
        XCTAssertEqual(plan.today.map(\.post.id), ["a"])
    }

    // MARK: Window and versions

    func testPostsOutsideYesterdayTodayTomorrowAreIgnored() {
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("yesterday", at("2026-12-17 20:00")),
            Fixtures.entry("later", at("2026-12-20 09:00")),
            Fixtures.entry("today", at("2026-12-18 20:00")),
        ])
        let plan = plan(snapshot, "2026-12-18 10:00")
        XCTAssertEqual(plan.today.map(\.post.id), ["today"])
        XCTAssertTrue(plan.tomorrow.isEmpty)
    }

    func testNoSnapshotAsksToOpenThePostApp() {
        XCTAssertEqual(plan(nil, "2026-12-18 10:00").phase, .signedOut)
        XCTAssertEqual(plan(nil, "2026-12-18 10:00").dayList(.large), .signedOut)
        XCTAssertEqual(plan(nil, "2026-12-18 10:00").nextPost(), .signedOut)
    }

    // MARK: Change dates

    func testChangeDatesCoverPostTimesEveningsAndMidnightsInOrder() {
        let snapshot = Fixtures.threePosts()
        let now = at("2026-12-18 10:00")
        let dates = TodayPlan.changeDates(snapshot: snapshot, after: now, calendar: london)
        XCTAssertEqual(dates, [
            at("2026-12-18 12:30"), at("2026-12-18 18:00"), at("2026-12-18 19:00"),
            at("2026-12-19 00:00"), at("2026-12-19 08:30"), at("2026-12-19 18:00"), at("2026-12-20 00:00"),
        ])
    }

    func testChangeDatesAreEmptyBeforeNothingAndNeverInThePast() {
        let dates = TodayPlan.changeDates(snapshot: nil, after: at("2026-12-18 23:30"), calendar: london)
        XCTAssertEqual(dates, [at("2026-12-19 00:00"), at("2026-12-19 18:00"), at("2026-12-20 00:00")])
        XCTAssertTrue(dates.allSatisfy { $0 > at("2026-12-18 23:30") })
    }

    func testChangeDatesFollowDaylightSavingMidnights() {
        let calendar = Fixtures.newYork
        let dates = TodayPlan.changeDates(snapshot: nil, after: at("2026-03-08 10:00", calendar), calendar: calendar)
        XCTAssertEqual(dates, [at("2026-03-08 18:00", calendar), at("2026-03-09 00:00", calendar), at("2026-03-09 18:00", calendar), at("2026-03-10 00:00", calendar)])
        XCTAssertEqual(dates[1].timeIntervalSince(at("2026-03-08 00:00", calendar)), 23 * 3600)
    }

    func testWalkingTheChangeDatesLeadsThroughTheDay() {
        let day = "2026-12-18"
        let snapshot = Fixtures.snapshot([
            Fixtures.entry("miso", at("\(day) 09:00"), title: "Miso"),
            Fixtures.entry("chicken", at("\(day) 12:30"), title: "Chicken"),
            Fixtures.entry("noodles", at("\(day) 19:00"), title: "Noodles"),
            Fixtures.entry("pesto", at("2026-12-19 08:30"), title: "Pesto"),
            Fixtures.entry("veg", at("2026-12-19 18:00"), title: "Veg"),
        ])
        let start = at("\(day) 08:00")
        let moments = [start] + TodayPlan.changeDates(snapshot: snapshot, after: start, calendar: london)
        let leads = moments.map { TodayPlan(snapshot: snapshot, at: $0, calendar: london).lead?.post.title }
        XCTAssertEqual(moments.count, 9)
        XCTAssertEqual(leads, ["Miso", "Chicken", "Noodles", "Noodles", "Pesto", "Pesto", "Veg", nil, nil])
    }
}
