import Foundation

/// A short note beside a day's name. The views turn it into words.
public enum DayStatus: Equatable, Sendable {
    case none
    /// "2 of 3 posted": only posts the server confirmed.
    case progress(posted: Int, total: Int)
    /// "1 failed today"
    case failed(Int)
    /// "Today's done", with a check: something went out today and nothing is left.
    case done
    /// "5 posts"
    case count(Int)
    /// "+2 more"
    case more(Int)
}

/// An empty widget: the hat, a plain sentence and one line saying what to do or what is next.
public struct EmptyDay: Equatable, Sendable {
    public enum Title: Equatable, Sendable {
        case nothingToday, nothingTomorrow
    }

    public enum Detail: Equatable, Sendable {
        /// Tomorrow's first post.
        case next(Date)
        case status(DayStatus)
        case addPost
    }

    public let title: Title
    public let detail: Detail
    public let link: TodayLink
}

public struct DaySection: Equatable, Sendable {
    public let day: DayLabel
    public let status: DayStatus
    public let rows: [TodayPlan.Row]
    public let link: TodayLink
}

/// What the day list draws, row by row. The views only draw this.
public enum DayList: Equatable, Sendable {
    case signedOut
    case empty(EmptyDay)
    /// Small widget with one post to come: a larger picture.
    case single(DaySection)
    /// Small (two rows) and medium (three rows).
    case rows(DaySection)
    /// Large: today, then tomorrow.
    case sections(today: DaySection, tomorrow: DaySection)
}

/// What the next post widget draws.
public enum NextPost: Equatable, Sendable {
    case signedOut
    case empty(EmptyDay)
    case post(day: DayLabel, row: TodayPlan.Row, status: DayStatus, link: TodayLink)
}

public enum DayListSize: Equatable, Sendable {
    case small, medium, large

    var rowLimit: Int {
        switch self {
        case .small: 2
        case .medium: 3
        case .large: 4
        }
    }
}

public extension TodayPlan {
    /// Rows that fit, starting at the next post so posts that already went out never push it off the widget.
    /// With nothing left to come, the last ones.
    static func fit(_ rows: [Row], limit: Int) -> [Row] {
        guard let next = rows.firstIndex(where: { $0.state == .next }) else { return Array(rows.suffix(limit)) }
        let start = min(next, max(0, rows.count - limit))
        return Array(rows[start..<min(rows.count, start + limit)])
    }

    /// A post whose time passed may well be out, so a count that leaves it out would be wrong.
    private var awaitsConfirmation: Bool { today.contains { $0.state == .unconfirmed } }

    /// The note beside the leading day's name.
    var status: DayStatus {
        if failedToday > 0 { return .failed(failedToday) }
        if awaitsConfirmation { return .none }
        switch phase {
        case .today: return today.count > 1 ? .progress(posted: postedToday, total: today.count) : .none
        case .tomorrow, .emptyTomorrow:
            if postedToday == 0 { return .none }
            // "Today's done" is a claim, so it needs the server's word for every post.
            return postedToday == today.count ? .done : .progress(posted: postedToday, total: today.count)
        case .signedOut, .emptyToday: return .none
        }
    }

    private var leadDay: DayLabel { phase == .today ? .today : .tomorrow }
    private var leadRows: [Row] { phase == .today ? today : tomorrow }

    private func section(_ day: DayLabel, status: DayStatus, rows: [Row]) -> DaySection {
        DaySection(day: day, status: status, rows: rows, link: dayLink(day))
    }

    private var empty: EmptyDay {
        if phase == .emptyTomorrow {
            let detail: EmptyDay.Detail = status == .none ? .addPost : .status(status)
            return EmptyDay(title: .nothingTomorrow, detail: detail, link: dayLink(.tomorrow))
        }
        let detail: EmptyDay.Detail = if let first = tomorrow.first {
            .next(first.post.publishTime)
        } else {
            .addPost
        }
        return EmptyDay(title: .nothingToday, detail: detail, link: dayLink(.today))
    }

    func dayList(_ size: DayListSize) -> DayList {
        if phase == .signedOut { return .signedOut }
        if size == .large {
            if today.isEmpty && tomorrow.isEmpty { return .empty(empty) }
            let shownToday = Self.fit(today, limit: size.rowLimit)
            let shownTomorrow = Array(tomorrow.prefix(7 - shownToday.count))
            let more = tomorrow.count - shownTomorrow.count
            let todayStatus: DayStatus = if failedToday > 0 {
                .failed(failedToday)
            } else if today.isEmpty || awaitsConfirmation {
                .none
            } else {
                .progress(posted: postedToday, total: today.count)
            }
            return .sections(
                today: section(.today, status: todayStatus, rows: shownToday),
                tomorrow: section(.tomorrow, status: more > 0 ? .more(more) : .none, rows: shownTomorrow)
            )
        }
        guard lead != nil else { return .empty(empty) }
        if size == .medium {
            let note: DayStatus = if failedToday > 0 || phase == .today {
                status
            } else if tomorrow.count > size.rowLimit {
                .count(tomorrow.count)
            } else {
                status
            }
            return .rows(section(leadDay, status: note, rows: Self.fit(leadRows, limit: size.rowLimit)))
        }
        let coming = leadRows.filter { $0.state.isUpcoming }
        let more = coming.count - size.rowLimit
        if coming.count == 1 {
            return .single(section(leadDay, status: failedToday > 0 ? .failed(failedToday) : .none, rows: coming))
        }
        let note: DayStatus = failedToday > 0 ? .failed(failedToday) : more > 0 ? .more(more) : .none
        return .rows(section(leadDay, status: note, rows: Array(coming.prefix(size.rowLimit))))
    }

    func nextPost() -> NextPost {
        switch phase {
        case .signedOut: .signedOut
        case .emptyToday, .emptyTomorrow: .empty(empty)
        case .today, .tomorrow:
            lead.map { .post(day: leadDay, row: $0, status: status, link: link(for: $0)) } ?? .empty(empty)
        }
    }
}
