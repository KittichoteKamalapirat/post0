import Post0Today
import SwiftUI
import WidgetKit

struct TodayEntry: TimelineEntry {
    let date: Date
    let plan: TodayPlan
}

/// What every widget in the bundle reads: the snapshot the app wrote and the app's calendar.
enum TodayWidgetData {
    /// A variable only so the rendering tests can point the views at a folder of their own.
    static var store: TodayStore? = TodayStore.appGroup()
    static var calendar: Calendar { TodayCalendar.display(from: .autoupdatingCurrent) }
    /// Where the asset catalog lives: the extension in the app, the test bundle in the rendering tests.
    static let bundle = Bundle(for: BundleToken.self)

    private final class BundleToken {}
}

/// One timeline entry now and one at every moment the answer can change, so a widget moves on the minute
/// a post goes out or the day ends without the app running.
struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry {
        TodayPreviewData.entry(at: .now)
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        let now = Date()
        completion(context.isPreview ? TodayPreviewData.entry(at: now) : entry(at: now, snapshot: TodayWidgetData.store?.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        let now = Date()
        let snapshot = TodayWidgetData.store?.load()
        let moments = [now] + TodayPlan.changeDates(snapshot: snapshot, after: now, calendar: TodayWidgetData.calendar)
        completion(Timeline(entries: moments.map { entry(at: $0, snapshot: snapshot) }, policy: .atEnd))
    }

    private func entry(at date: Date, snapshot: TodaySnapshot?) -> TodayEntry {
        TodayEntry(date: date, plan: TodayPlan(snapshot: snapshot, at: date, calendar: TodayWidgetData.calendar))
    }
}
