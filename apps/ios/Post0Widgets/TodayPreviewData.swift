import Post0Today
import SwiftUI
import WidgetKit

/// Sample posts for the widget gallery and Xcode previews. No pictures, so nothing here depends on a signed-in account.
enum TodayPreviewData {
    static func entry(at now: Date) -> TodayEntry {
        let calendar = TodayWidgetData.calendar
        return TodayEntry(date: now, plan: TodayPlan(snapshot: snapshot(around: now, calendar: calendar), at: now, calendar: calendar))
    }

    static func snapshot(around now: Date, calendar: Calendar) -> TodaySnapshot {
        let today = calendar.startOfDay(for: now)
        func time(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date {
            let base = calendar.date(byAdding: .day, value: day, to: today) ?? today
            return calendar.date(bySettingHour: hour, minute: minute, second: 0, of: base) ?? base
        }
        func post(_ id: String, _ time: Date, _ title: String, _ platforms: [TodaySnapshot.Platform], _ outcome: TodaySnapshot.Outcome = .pending) -> [TodaySnapshot.Entry] {
            platforms.enumerated().map { index, platform in
                TodaySnapshot.Entry(postID: "\(id)-\(index)", channelID: "\(id)-\(platform.rawValue)", platform: platform,
                                    publishTime: time, title: title, outcome: outcome)
            }
        }
        let entries = post("miso", time(0, 9), "Miso rice bowl in 10 minutes", [.instagram, .tiktok], .published)
            + post("chicken", time(0, 12, 30), "One pan tomato chicken", [.youtube], .published)
            + post("noodles", time(0, 19), "Chilli egg noodles, up close", [.instagram, .tiktok, .youtube])
            + post("pesto", time(1, 8, 30), "Pesto pasta for tired evenings", [.instagram])
            + post("veg", time(1, 18), "One tray of roast vegetables", [.tiktok, .youtube])
        return TodaySnapshot(coveredUntil: now.addingTimeInterval(30 * 86_400), entries: entries)
    }
}

#Preview("Day list", as: .systemMedium) {
    DayListWidget()
} timeline: {
    TodayPreviewData.entry(at: .now)
}

#Preview("Next post", as: .systemSmall) {
    NextPostWidget()
} timeline: {
    TodayPreviewData.entry(at: .now)
}
