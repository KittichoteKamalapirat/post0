import SwiftUI
import WidgetKit

@main
struct Post0WidgetsBundle: WidgetBundle {
    var body: some Widget {
        DayListWidget()
        NextPostWidget()
    }
}

struct DayListWidget: Widget {
    static let kind = "Post0DayList"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Self.kind, provider: TodayProvider()) { entry in
            DayListWidgetView(entry: entry)
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Day list")
        .description("What Post0 publishes today, or tomorrow once today is done.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct NextPostWidget: Widget {
    static let kind = "Post0NextPost"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Self.kind, provider: TodayProvider()) { entry in
            NextPostWidgetView(entry: entry)
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Next post")
        .description("Your next post, with a bigger picture.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}
