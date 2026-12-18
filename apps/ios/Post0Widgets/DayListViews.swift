import Post0Today
import SwiftUI
import WidgetKit

struct DayListWidget: Widget {
    static let kind = "Post0DayList"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Self.kind, provider: TodayProvider()) { entry in
            WidgetFamilyReader { DayListWidgetView(entry: entry, family: $0) }
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Day list")
        .description("What Post0 publishes today, or tomorrow once today is done.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct DayListWidgetView: View {
    let entry: TodayEntry
    let family: WidgetFamily

    private var size: DayListSize {
        switch family {
        case .systemMedium: .medium
        case .systemLarge: .large
        default: .small
        }
    }

    var body: some View {
        let layout = entry.plan.dayList(size)
        content(layout)
            // A glanceable widget has no room for the accessibility sizes: rows would clip instead of reading better.
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            .widgetURL(url(layout))
    }

    @ViewBuilder
    private func content(_ layout: DayList) -> some View {
        let calendar = TodayWidgetData.calendar
        switch layout {
        case .signedOut:
            OpenPost0View()
        case let .empty(empty):
            EmptyDayView(empty: empty, calendar: calendar)
        case let .single(section):
            SmallSingleDay(section: section, calendar: calendar)
        case let .rows(section) where size == .small:
            SmallDayRows(section: section, calendar: calendar)
        case let .rows(section):
            MediumDayRows(section: section, calendar: calendar)
        case let .sections(today, tomorrow):
            LargeDaySections(today: today, tomorrow: tomorrow, calendar: calendar)
        }
    }

    private func url(_ layout: DayList) -> URL? {
        switch layout {
        case .signedOut: nil
        case let .empty(empty): empty.link.url
        case let .single(section): section.rows.first.map { entry.plan.link(for: $0).url }
        case let .rows(section): section.link.url
        case let .sections(today, _): today.link.url
        }
    }
}

/// Small, one post to come: a larger picture and the title over two lines.
private struct SmallSingleDay: View {
    let section: DaySection
    let calendar: Calendar

    var body: some View {
        if let row = section.rows.first {
            VStack(alignment: .leading, spacing: 0) {
                DayHeader(day: section.day, status: section.status, compact: true)
                Spacer(minLength: 6)
                HStack(spacing: 10) {
                    StoredThumbnail(name: row.post.thumbnail, side: 52)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(row.post.publishTime, format: TodayCalendar.timeFormat(in: calendar))
                            .scaledFont(20, weight: .semibold, monospacedDigit: true)
                            .minimumScaleFactor(0.8)
                            .lineLimit(1)
                        ChannelMarks(platforms: row.post.platforms, size: 16)
                    }
                }
                Spacer(minLength: 6)
                Text(verbatim: row.displayTitle)
                    .scaledFont(13, weight: .medium)
                    .lineLimit(2)
                    .truncationMode(.tail)
                    .privacySensitive()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(section.day == .today ? "Today" : "Tomorrow"), \(row.spokenSummary(calendar: calendar))")
        }
    }
}

/// Small, two posts to come.
private struct SmallDayRows: View {
    let section: DaySection
    let calendar: Calendar

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            DayHeader(day: section.day, status: section.status, compact: true)
            Spacer(minLength: 6)
            VStack(alignment: .leading, spacing: 8) {
                ForEach(section.rows) { row in
                    HStack(spacing: 8) {
                        StoredThumbnail(name: row.post.thumbnail, side: 40)
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 4) {
                                Text(row.post.publishTime, format: TodayCalendar.timeFormat(in: calendar))
                                    .scaledFont(14, weight: .semibold, monospacedDigit: true)
                                    .fixedSize()
                                Spacer(minLength: 2)
                                ChannelMarks(platforms: row.post.platforms, size: 16)
                            }
                            Text(verbatim: row.displayTitle)
                                .scaledFont(12)
                                .lineLimit(1)
                                .truncationMode(.tail)
                                .privacySensitive()
                        }
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(row.spokenSummary(calendar: calendar))
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Medium: up to three rows, starting at the next post.
private struct MediumDayRows: View {
    let section: DaySection
    let calendar: Calendar

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            DayHeader(day: section.day, status: section.status)
            Spacer(minLength: 8)
            VStack(alignment: .leading, spacing: 8) {
                ForEach(section.rows) { row in
                    Link(destination: TodayLink.post(id: row.post.id).url) {
                        PostRow(row: row, calendar: calendar)
                    }
                }
            }
            Spacer(minLength: 0)
        }
    }
}

/// Large: up to four posts of today, then tomorrow, seven rows in all.
private struct LargeDaySections: View {
    let today: DaySection
    let tomorrow: DaySection
    let calendar: Calendar

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            section(today)
            section(tomorrow).padding(.top, 14)
            Spacer(minLength: 0)
        }
    }

    private func section(_ section: DaySection) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            DayHeader(day: section.day, status: section.status)
            if section.rows.isEmpty {
                Text("Nothing scheduled")
                    .scaledFont(13, weight: .medium)
                    .foregroundStyle(.secondary)
            }
            ForEach(section.rows) { row in
                Link(destination: TodayLink.post(id: row.post.id).url) {
                    PostRow(row: row, calendar: calendar)
                }
            }
        }
    }
}
