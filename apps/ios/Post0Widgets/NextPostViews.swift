import Post0Today
import SwiftUI
import WidgetKit

struct NextPostWidget: Widget {
    static let kind = "Post0NextPost"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Self.kind, provider: TodayProvider()) { entry in
            WidgetFamilyReader { NextPostWidgetView(entry: entry, family: $0) }
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Next post")
        .description("Your next post, with a bigger picture.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct NextPostWidgetView: View {
    let entry: TodayEntry
    let family: WidgetFamily

    var body: some View {
        let next = entry.plan.nextPost()
        content(next)
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            .widgetURL(url(next))
    }

    @ViewBuilder
    private func content(_ next: NextPost) -> some View {
        let calendar = TodayWidgetData.calendar
        switch next {
        case .signedOut:
            OpenPost0View().padding(16)
        case let .empty(empty):
            EmptyDayView(empty: empty, calendar: calendar).padding(16)
        case let .post(day, row, status, _):
            if family == .systemMedium {
                MediumNextPost(day: day, row: row, status: status, calendar: calendar)
            } else {
                SmallNextPost(day: day, row: row, status: status, calendar: calendar)
            }
        }
    }

    private func url(_ next: NextPost) -> URL? {
        switch next {
        case .signedOut: nil
        case let .empty(empty): empty.link.url
        case let .post(_, _, _, link): link.url
        }
    }
}

/// "Today" over the time.
private struct WhenHeader: View {
    let day: DayLabel
    let row: TodayPlan.Row
    let calendar: Calendar

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            // The time is the point of this widget, so at large text sizes it shrinks before it would ever truncate.
            Text(day.title)
                .scaledFont(12, weight: .semibold)
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(row.post.publishTime, format: TodayCalendar.timeFormat(in: calendar))
                .scaledFont(20, weight: .semibold, monospacedDigit: true)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }
}

private struct SmallNextPost: View {
    let day: DayLabel
    let row: TodayPlan.Row
    let status: DayStatus
    let calendar: Calendar

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                WhenHeader(day: day, row: row, calendar: calendar)
                Spacer(minLength: 4)
                StoredThumbnail(name: row.post.thumbnail, side: 60)
            }
            Spacer(minLength: 6)
            Text(verbatim: row.displayTitle)
                .scaledFont(15, weight: .semibold)
                .lineLimit(2)
                .truncationMode(.tail)
                .privacySensitive()
            Spacer(minLength: 6)
            if case .failed = status {
                DayStatusView(status: status).scaledFont(12, weight: .medium)
            } else {
                ChannelMarks(platforms: row.post.platforms, size: 18)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.spokenSummary(calendar: calendar))
    }
}

private struct MediumNextPost: View {
    let day: DayLabel
    let row: TodayPlan.Row
    let status: DayStatus
    let calendar: Calendar

    var body: some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                WhenHeader(day: day, row: row, calendar: calendar)
                Spacer(minLength: 8)
                Text(verbatim: row.displayTitle)
                    .scaledFont(17, weight: .semibold)
                    .lineLimit(2)
                    .truncationMode(.tail)
                    .privacySensitive()
                Spacer(minLength: 8)
                HStack {
                    ChannelMarks(platforms: row.post.platforms, size: 20)
                    Spacer(minLength: 6)
                    DayStatusView(status: status)
                        .scaledFont(12, weight: .medium)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            // The picture is taller than any medium widget and cropped to it, so it bleeds off the top, right and bottom
            // on every iPhone. As an overlay it cannot push the text down.
            Color.clear
                .frame(width: 142)
                .overlay { StoredThumbnail(name: row.post.thumbnail, width: 142, height: 200, corner: 0) }
                .clipped()
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.spokenSummary(calendar: calendar))
    }
}
