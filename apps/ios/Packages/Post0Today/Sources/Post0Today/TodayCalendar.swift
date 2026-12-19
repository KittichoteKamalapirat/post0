import Foundation

/// How the app and the widgets read the clock, so a post sits on the same day and at the same time in both.
public enum TodayCalendar {
    /// The Gregorian calendar in the device's time zone, locale and first weekday: the calendar the Posts calendar groups days by.
    public static func display(from device: Calendar) -> Calendar {
        var result = Calendar(identifier: .gregorian)
        result.locale = device.locale ?? .current
        result.timeZone = device.timeZone
        result.firstWeekday = device.firstWeekday
        return result
    }

    /// Two-digit 24-hour time, as on the Posts calendar's day cells.
    public static func timeFormat(in calendar: Calendar) -> Date.VerbatimFormatStyle {
        .verbatim(
            "\(hour: .twoDigits(clock: .twentyFourHour, hourCycle: .zeroBased)):\(minute: .twoDigits)",
            timeZone: calendar.timeZone, calendar: calendar
        )
    }
}
