import Foundation
@testable import Post0Today

enum Fixtures {
    static func calendar(_ identifier: String) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: identifier)!
        return calendar
    }

    static let tokyo = calendar("Asia/Tokyo")
    static let losAngeles = calendar("America/Los_Angeles")
    static let newYork = calendar("America/New_York")
    static let beirut = calendar("Asia/Beirut")
    static let london = calendar("Europe/London")

    /// "2026-12-18 14:00" read in the calendar's time zone.
    static func at(_ text: String, _ calendar: Calendar = london) -> Date {
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = text.count > 16 ? "yyyy-MM-dd HH:mm:ss" : "yyyy-MM-dd HH:mm"
        return formatter.date(from: text)!
    }

    static func entry(
        _ id: String,
        _ time: Date,
        title: String? = nil,
        channel: String = "ig",
        platform: TodaySnapshot.Platform = .instagram,
        outcome: TodaySnapshot.Outcome = .pending,
        thumbnail: String? = nil
    ) -> TodaySnapshot.Entry {
        TodaySnapshot.Entry(
            postID: id, channelID: channel, platform: platform, publishTime: time,
            title: title ?? "Post \(id)", outcome: outcome, thumbnail: thumbnail
        )
    }

    static func snapshot(_ entries: [TodaySnapshot.Entry]) -> TodaySnapshot {
        TodaySnapshot(coveredUntil: at("2027-01-18 00:00"), entries: entries)
    }

    /// The prototype's "Three posts" day: two out by noon, one at 19:00 to three channels, two more tomorrow.
    /// `confirmed` is whether the server has already said the two morning posts went out.
    static func threePosts(day: String = "2026-12-18", next: String = "2026-12-19", confirmed: Bool = true) -> TodaySnapshot {
        snapshot([
            entry("miso", at("\(day) 09:00"), title: "Miso rice bowl", outcome: confirmed ? .published : .pending),
            entry("chicken", at("\(day) 12:30"), title: "One pan tomato chicken", channel: "yt", platform: .youtube, outcome: confirmed ? .published : .pending),
            entry("noodles", at("\(day) 19:00"), title: "Chilli egg noodles", channel: "ig"),
            entry("noodles-tt", at("\(day) 19:00"), title: "Chilli egg noodles", channel: "tt", platform: .tiktok),
            entry("noodles-yt", at("\(day) 19:00"), title: "Chilli egg noodles", channel: "yt", platform: .youtube),
            entry("pesto", at("\(next) 08:30"), title: "Pesto pasta"),
            entry("veg", at("\(next) 18:00"), title: "Roast vegetables", channel: "tt", platform: .tiktok),
        ])
    }
}
