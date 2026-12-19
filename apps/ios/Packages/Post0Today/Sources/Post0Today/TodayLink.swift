import Foundation

/// Where a tap on a widget lands. It travels as a `post0://today/...` URL through the app's existing URL scheme.
public enum TodayLink: Equatable, Sendable {
    case post(id: String)
    case day(year: Int, month: Int, day: Int)

    private static let scheme = "post0"
    private static let host = "today"

    public static func day(of date: Date, calendar: Calendar) -> TodayLink {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return .day(year: parts.year ?? 1970, month: parts.month ?? 1, day: parts.day ?? 1)
    }

    public var url: URL {
        var components = URLComponents()
        components.scheme = Self.scheme
        components.host = Self.host
        switch self {
        case let .post(id):
            let segment = CharacterSet.urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))
            components.percentEncodedPath = "/post/" + (id.addingPercentEncoding(withAllowedCharacters: segment) ?? id)
        case let .day(year, month, day):
            components.path = "/day/" + String(format: "%04d-%02d-%02d", year, month, day)
        }
        // Scheme, host and a path are always valid.
        return components.url!
    }

    public init?(url: URL) {
        guard url.scheme == Self.scheme, url.host == Self.host else { return nil }
        let parts = url.pathComponents.dropFirst()
        guard parts.count == 2, let last = parts.last, let kind = parts.first else { return nil }
        switch kind {
        case "post" where !last.isEmpty:
            self = .post(id: last)
        case "day":
            let numbers = last.split(separator: "-").compactMap { Int($0) }
            guard numbers.count == 3, (1...12).contains(numbers[1]), (1...31).contains(numbers[2]) else { return nil }
            self = .day(year: numbers[0], month: numbers[1], day: numbers[2])
        default:
            return nil
        }
    }

    /// Start of the linked day in the calendar the app shows posts in.
    public func startOfDay(in calendar: Calendar) -> Date? {
        guard case let .day(year, month, day) = self else { return nil }
        return calendar.date(from: DateComponents(year: year, month: month, day: day)).map(calendar.startOfDay(for:))
    }
}
