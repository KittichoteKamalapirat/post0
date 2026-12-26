import Foundation
import Post0Today

enum PostsFilter: String, CaseIterable {
    case all = "All"
    case scheduled = "Scheduled"
    case drafts = "Drafts"
    case published = "Published"
    case failed = "Failed"
    case processing = "Processing"

    func publications(in rows: [PublicationRow]) -> [PublicationRow] {
        let matching = rows.filter { row in
            switch (self, row.status) {
            case (.all, _), (.scheduled, .pending), (.published, .published),
                 (.failed, .failed), (.processing, .processing): true
            default: false
            }
        }
        return self == .scheduled ? matching.sorted { $0.publishTime < $1.publishTime } : matching
    }
}

struct PostsMonth {
    let calendar: Calendar
    let interval: DateInterval
    let days: [Date]
    let leadingSpaces: Int
    let weekdays: [String]

    init(containing date: Date, calendar: Calendar) {
        self.calendar = calendar
        let interval = calendar.dateInterval(of: .month, for: date)!
        self.interval = interval
        let count = calendar.range(of: .day, in: .month, for: date)!.count
        days = (0..<count).compactMap { calendar.date(byAdding: .day, value: $0, to: interval.start) }
        let first = calendar.firstWeekday
        leadingSpaces = (calendar.component(.weekday, from: interval.start) - first + 7) % 7
        let labels = calendar.veryShortStandaloneWeekdaySymbols
        weekdays = (0..<7).map { labels[($0 + first - 1) % 7] }
    }

    /// Shared with the Home Screen widgets, so a post is on the same day and at the same time in both.
    static func displayCalendar(from device: Calendar) -> Calendar {
        TodayCalendar.display(from: device)
    }

    func title() -> String {
        let date = interval.start
        let name = calendar.standaloneMonthSymbols[calendar.component(.month, from: date) - 1]
        return "\(name) \(calendar.component(.year, from: date))"
    }

    static let visibleWeeks = 6

    var visibleDays: [Date] {
        (0..<(Self.visibleWeeks * 7)).map {
            calendar.date(byAdding: .day, value: $0 - leadingSpaces, to: interval.start)!
        }
    }

    var gridWindow: PublicationWindow {
        let start = calendar.date(byAdding: .day, value: -leadingSpaces, to: interval.start)!
        let end = calendar.date(byAdding: .day, value: Self.visibleWeeks * 7, to: start)!
        return try! PublicationWindow(start: start, end: end)
    }

    var window: PublicationWindow {
        // PublishingClient encodes whole seconds. Request through midnight and exclude it from this month's agenda.
        try! PublicationWindow(start: interval.start, end: interval.end)
    }

    func covered(by snapshot: PublicationSnapshot) -> Bool {
        snapshot.window.start <= gridWindow.start && snapshot.window.end >= gridWindow.end.addingTimeInterval(-0.001)
    }

    func agenda(_ rows: [PublicationRow], includingAdjacentDays: Bool = false) -> [Date: [PublicationRow]] {
        let range = includingAdjacentDays ? gridWindow : window
        let posts = rows.filter { range.start <= $0.publishTime && $0.publishTime < range.end }
            .sorted { $0.publishTime < $1.publishTime }
        return Dictionary(grouping: posts) { calendar.startOfDay(for: $0.publishTime) }
    }

    /// A day's calendar items: posts saved together for several channels at the same time are one item.
    static func items(in posts: [PublicationRow], grouped: Bool) -> [[PublicationRow]] {
        guard grouped else { return posts.map { [$0] } }
        var items: [[PublicationRow]] = []
        var index: [String: Int] = [:]
        for post in posts {
            guard let batch = post.batch else { items.append([post]); continue }
            let key = "\(batch)|\(post.publishTime.timeIntervalSince1970)"
            if let at = index[key] { items[at].append(post) } else { index[key] = items.count; items.append([post]) }
        }
        return items
    }

    static func platforms(in posts: [PublicationRow]) -> [PublicationPlatform] {
        posts.reduce(into: []) { platforms, post in
            let platform = post.channel.platform
            if !platforms.contains(platform) { platforms.append(platform) }
        }
    }
}

/// The seven days of the week that holds a date, starting on the calendar's first weekday.
struct PostsWeek {
    let calendar: Calendar
    let days: [Date]

    init(containing date: Date, calendar: Calendar) {
        self.calendar = calendar
        let start = calendar.dateInterval(of: .weekOfYear, for: date)!.start
        days = (0..<7).map { calendar.date(byAdding: .day, value: $0, to: start)! }
    }

    var start: Date { days[0] }

    /// "Dec 21 – 27", or "Dec 28 – Jan 3" across months.
    func title() -> String {
        let formatter = DateIntervalFormatter()
        formatter.calendar = calendar
        formatter.locale = calendar.locale
        formatter.timeZone = calendar.timeZone
        formatter.dateTemplate = "MMMd"
        return formatter.string(from: days[0], to: days[6])
    }
}
