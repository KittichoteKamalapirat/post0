import Foundation

/// Decides what the widgets show for a moment in time. Pure: a snapshot, a date and a calendar go in,
/// the answer comes out, so every rule can be tested without a widget.
///
/// The day rule. The next post still to come today leads. With none left, an empty today waits until
/// 18:00 because the creator may still add a post, and then tomorrow leads. A failed post stays in
/// the header until midnight because it is still one of today's posts.
public struct TodayPlan: Equatable, Sendable {
    public enum Phase: Equatable, Sendable {
        /// No snapshot: signed out, not written yet, or older than the days it covers.
        case signedOut
        /// A post is still to come today.
        case today
        /// Today is over, or empty and past 18:00, and tomorrow has posts.
        case tomorrow
        /// Nothing scheduled today yet, and it is before 18:00.
        case emptyToday
        /// Nothing to show tomorrow either.
        case emptyTomorrow
    }

    public struct Row: Equatable, Sendable, Identifiable {
        public enum State: Equatable, Sendable {
            /// The first post still to come: where the list starts.
            case next
            case upcoming
            /// The server said every channel published.
            case published
            /// The time has passed and the server has not confirmed it. Neutral: no check, no failure.
            case unconfirmed
            case failed

            public var isUpcoming: Bool { self == .next || self == .upcoming }
        }

        public let post: TodayPost
        public let state: State
        public var id: String { post.id }
    }

    /// The hour at which an empty today gives way to tomorrow.
    public static let eveningHour = 18

    public let phase: Phase
    public let calendar: Calendar
    public let today: [Row]
    public let tomorrow: [Row]
    public let startOfToday: Date
    public let startOfTomorrow: Date

    /// The post the widgets lead with.
    public var lead: Row? {
        switch phase {
        case .today: today.first(where: { $0.state == .next })
        case .tomorrow: tomorrow.first(where: { $0.state == .next })
        case .signedOut, .emptyToday, .emptyTomorrow: nil
        }
    }

    public var postedToday: Int { today.filter { $0.state == .published }.count }
    public var failedToday: Int { today.filter { $0.state == .failed }.count }

    public init(snapshot: TodaySnapshot?, at now: Date, calendar: Calendar) {
        self.calendar = calendar
        let startOfToday = calendar.startOfDay(for: now)
        let startOfTomorrow = Self.startOfDay(1, after: startOfToday, calendar: calendar)
        let startAfter = Self.startOfDay(2, after: startOfToday, calendar: calendar)
        self.startOfToday = startOfToday
        self.startOfTomorrow = startOfTomorrow
        guard let snapshot, now < snapshot.coveredUntil else {
            phase = .signedOut
            today = []
            tomorrow = []
            return
        }
        let posts = TodayPost.grouping(snapshot.entries)
        let todayPosts = posts.filter { startOfToday <= $0.publishTime && $0.publishTime < startOfTomorrow }
        let tomorrowPosts = posts.filter { startOfTomorrow <= $0.publishTime && $0.publishTime < startAfter }
        var todayRows = todayPosts.map { Row(post: $0, state: Self.state(of: $0, at: now)) }
        var tomorrowRows = tomorrowPosts.map { Row(post: $0, state: Self.state(of: $0, at: now)) }
        let evening = Self.evening(on: startOfToday, calendar: calendar)
        if let next = todayRows.firstIndex(where: { $0.state == .upcoming }) {
            todayRows[next] = Row(post: todayRows[next].post, state: .next)
            phase = .today
        } else if todayRows.isEmpty, now < evening {
            phase = .emptyToday
        } else if let next = tomorrowRows.firstIndex(where: { $0.state == .upcoming }) {
            tomorrowRows[next] = Row(post: tomorrowRows[next].post, state: .next)
            phase = .tomorrow
        } else {
            phase = .emptyTomorrow
        }
        today = todayRows
        tomorrow = tomorrowRows
    }

    private static func state(of post: TodayPost, at now: Date) -> Row.State {
        switch post.outcome {
        case .failed: .failed
        case .published: .published
        case .pending: now < post.publishTime ? .upcoming : .unconfirmed
        }
    }

    /// Some time zones skip midnight when the clocks change, so a day is added and then its real start is taken.
    private static func startOfDay(_ days: Int, after start: Date, calendar: Calendar) -> Date {
        calendar.startOfDay(for: calendar.date(byAdding: .day, value: days, to: start)
            ?? start.addingTimeInterval(TimeInterval(days * 86_400)))
    }

    private static func evening(on startOfDay: Date, calendar: Calendar) -> Date {
        calendar.date(bySettingHour: eveningHour, minute: 0, second: 0, of: startOfDay)
            ?? startOfDay.addingTimeInterval(TimeInterval(eveningHour * 3600))
    }

    /// Moments after `now` at which the answer can change, through the start of the day after tomorrow:
    /// every post time, both evenings and both midnights. A timeline holds one entry for each.
    public static func changeDates(snapshot: TodaySnapshot?, after now: Date, calendar: Calendar) -> [Date] {
        let startOfToday = calendar.startOfDay(for: now)
        let startOfTomorrow = startOfDay(1, after: startOfToday, calendar: calendar)
        let startAfter = startOfDay(2, after: startOfToday, calendar: calendar)
        var moments: Set<Date> = [
            startOfTomorrow, startAfter,
            evening(on: startOfToday, calendar: calendar), evening(on: startOfTomorrow, calendar: calendar),
        ]
        for entry in snapshot?.entries ?? [] where startOfToday <= entry.publishTime && entry.publishTime < startAfter {
            moments.insert(entry.publishTime)
        }
        return moments.filter { $0 > now }.sorted()
    }

    public func link(for row: Row) -> TodayLink { .post(id: row.post.id) }

    public func dayLink(_ day: DayLabel) -> TodayLink {
        .day(of: day == .today ? startOfToday : startOfTomorrow, calendar: calendar)
    }
}

public enum DayLabel: Equatable, Sendable {
    case today, tomorrow
}
