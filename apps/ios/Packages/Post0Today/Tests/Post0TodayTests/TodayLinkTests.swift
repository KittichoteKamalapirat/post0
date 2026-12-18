import XCTest
@testable import Post0Today

final class TodayLinkTests: XCTestCase {
    func testAPostLinkRoundTripsThroughItsURL() {
        let link = TodayLink.post(id: "cm9x-ab12")
        XCTAssertEqual(link.url.absoluteString, "post0://today/post/cm9x-ab12")
        XCTAssertEqual(TodayLink(url: link.url), link)
    }

    func testADayLinkRoundTripsAndFindsTheDayInTheAppsCalendar() throws {
        let link = TodayLink.day(of: Fixtures.at("2026-03-08 23:30", Fixtures.newYork), calendar: Fixtures.newYork)
        XCTAssertEqual(link, .day(year: 2026, month: 3, day: 8))
        XCTAssertEqual(link.url.absoluteString, "post0://today/day/2026-03-08")
        XCTAssertEqual(TodayLink(url: link.url), link)
        XCTAssertEqual(link.startOfDay(in: Fixtures.newYork), Fixtures.at("2026-03-08 00:00", Fixtures.newYork))
        XCTAssertNil(TodayLink.post(id: "a").startOfDay(in: Fixtures.newYork))
    }

    func testAnIdThatNeedsEscapingStillRoundTrips() {
        let link = TodayLink.post(id: "a b/c")
        XCTAssertEqual(TodayLink(url: link.url), link)
    }

    func testOtherURLsAreNotWidgetLinks() {
        for text in [
            "post0://integrations?added=x", "post0://auth/callback", "post0://today", "post0://today/post",
            "post0://today/post/", "post0://today/day/2026-13-01", "post0://today/day/soon", "post0://today/other/1",
            "https://today/post/1", "post0://today/post/a/b",
        ] {
            XCTAssertNil(TodayLink(url: URL(string: text)!), text)
        }
    }
}

final class TodayCalendarTests: XCTestCase {
    func testTheDisplayCalendarIsGregorianInTheDevicesTimeZone() {
        var device = Calendar(identifier: .buddhist)
        device.timeZone = TimeZone(identifier: "Asia/Bangkok")!
        device.firstWeekday = 2
        let display = TodayCalendar.display(from: device)
        XCTAssertEqual(display.identifier, .gregorian)
        XCTAssertEqual(display.timeZone.identifier, "Asia/Bangkok")
        XCTAssertEqual(display.firstWeekday, 2)
        XCTAssertEqual(display.component(.year, from: Fixtures.at("2026-12-18 10:00", display)), 2026)
    }

    func testTimesAreTwentyFourHourInTheCalendarsTimeZone() {
        let instant = Fixtures.at("2026-12-18 19:05", Fixtures.tokyo)
        XCTAssertEqual(instant.formatted(TodayCalendar.timeFormat(in: Fixtures.tokyo)), "19:05")
        XCTAssertEqual(instant.formatted(TodayCalendar.timeFormat(in: Fixtures.losAngeles)), "02:05")
    }
}
