import Post0Today
import SwiftUI
import UIKit
import WidgetKit

extension TodaySnapshot.Platform {
    var assetName: String? {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube: "PlatformYouTube"
        case .facebook: "PlatformFacebook"
        case .threads: "PlatformThreads"
        case .linkedin: "PlatformLinkedIn"
        case .x: "PlatformX"
        case .pinterest: "PlatformPinterest"
        case .other: nil
        }
    }

    var displayName: String {
        switch self {
        case .instagram: "Instagram"
        case .tiktok: "TikTok"
        case .youtube: "YouTube"
        case .facebook: "Facebook"
        case .threads: "Threads"
        case .linkedin: "LinkedIn"
        case .x: "X"
        case .pinterest: "Pinterest"
        case .other: "Other channel"
        }
    }
}

extension Image {
    /// Pictures stay recognisable in the tinted Home Screen style, only without their colour.
    @ViewBuilder
    func desaturatedWhenTinted() -> some View {
        if #available(iOS 18.0, *) {
            widgetAccentedRenderingMode(.desaturated)
        } else {
            self
        }
    }

    /// Platform marks keep their brand colours in the tinted style.
    @ViewBuilder
    func fullColorWhenTinted() -> some View {
        if #available(iOS 18.0, *) {
            widgetAccentedRenderingMode(.fullColor)
        } else {
            self
        }
    }
}

/// A text size from the design that still follows Dynamic Type: the number is the size at the default text size.
private struct ScaledFont: ViewModifier {
    @ScaledMetric private var size: CGFloat
    private let weight: Font.Weight
    private let monospacedDigit: Bool

    init(size: CGFloat, weight: Font.Weight, monospacedDigit: Bool) {
        _size = ScaledMetric(wrappedValue: size)
        self.weight = weight
        self.monospacedDigit = monospacedDigit
    }

    func body(content: Content) -> some View {
        let font = Font.system(size: size, weight: weight)
        content.font(monospacedDigit ? font.monospacedDigit() : font)
    }
}

extension View {
    func scaledFont(_ size: CGFloat, weight: Font.Weight = .regular, monospacedDigit: Bool = false) -> some View {
        modifier(ScaledFont(size: size, weight: weight, monospacedDigit: monospacedDigit))
    }
}

/// WidgetKit hands the family to a view through an environment value that cannot be set from outside,
/// so this reads it once and passes it on as a plain value.
struct WidgetFamilyReader<Content: View>: View {
    @Environment(\.widgetFamily) private var family
    let content: (WidgetFamily) -> Content

    var body: some View { content(family) }
}

/// The failure colour on a light or dark widget. Post0Design.failure is tuned for the light app, so dark
/// widgets use a lighter tone of the same red.
struct FailureStyle: ShapeStyle {
    func resolve(in environment: EnvironmentValues) -> Color {
        environment.colorScheme == .dark ? Post0Design.failureOnDark : Post0Design.failure
    }
}

struct PublishedCheck: View {
    let size: CGFloat

    var body: some View {
        Image(systemName: "checkmark.circle.fill")
            .font(.system(size: size))
            .foregroundStyle(Post0Design.success)
            .accessibilityHidden(true)
    }
}

/// The hat from the app icon: a small mark for empty widgets, never the bird.
struct PostHat: View {
    let size: CGFloat

    var body: some View {
        Image("Post0Hat", bundle: TodayWidgetData.bundle)
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .foregroundStyle(.primary)
            .accessibilityHidden(true)
    }
}

/// A platform mark. Icons are small in widgets, which the owner accepted for widgets only. The YouTube mark keeps
/// its whole shape inside a white tile and is never cropped, recoloured or faded.
struct ChannelMark: View {
    let platform: TodaySnapshot.Platform
    let size: CGFloat

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.25, style: .continuous)
        ZStack {
            (platform == .tiktok ? Color.black : Color.white)
            if let asset = platform.assetName {
                Image(asset, bundle: TodayWidgetData.bundle)
                    .resizable()
                    .fullColorWhenTinted()
                    .scaledToFit()
                    .frame(width: size * (platform == .youtube ? 0.8 : 1))
            } else {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: size * 0.55, weight: .semibold))
                    .foregroundStyle(.black)
            }
        }
        .frame(width: size, height: size)
        .clipShape(shape)
        .overlay {
            if platform == .youtube { shape.strokeBorder(Color.black.opacity(0.12), lineWidth: 1) }
        }
        .background {
            // One point of the widget's own background around each icon, so an icon on top cuts into the one beneath.
            RoundedRectangle(cornerRadius: size * 0.25 + 1, style: .continuous).fill(.background).padding(-1)
        }
    }
}

/// Every channel a post goes to, overlapping by a third of their size with the first on top.
struct ChannelMarks: View {
    let platforms: [TodaySnapshot.Platform]
    let size: CGFloat

    private static let limit = 4

    var body: some View {
        HStack(spacing: -size / 3) {
            ForEach(Array(platforms.prefix(Self.limit).enumerated()), id: \.offset) { index, platform in
                ChannelMark(platform: platform, size: size).zIndex(Double(Self.limit - index))
            }
            if platforms.count > Self.limit {
                Text("+\(platforms.count - Self.limit)")
                    .font(.system(size: size * 0.6, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .padding(.leading, size / 2)
            }
        }
        .accessibilityHidden(true)
    }
}

/// A downscaled picture from the shared folder, decoded at the size it is drawn so a widget stays far below its memory limit.
struct StoredThumbnail: View {
    let name: String?
    let width: CGFloat
    let height: CGFloat
    var corner: CGFloat?
    @Environment(\.displayScale) private var displayScale

    init(name: String?, side: CGFloat) {
        self.init(name: name, width: side, height: side)
    }

    init(name: String?, width: CGFloat, height: CGFloat, corner: CGFloat? = nil) {
        self.name = name
        self.width = width
        self.height = height
        self.corner = corner
    }

    var body: some View {
        ZStack {
            if let image = decoded {
                Image(uiImage: image).resizable().desaturatedWhenTinted().scaledToFill()
            } else {
                Post0Design.quietFill
                Image(systemName: "text.alignleft")
                    .font(.system(size: min(width, height) * 0.35, weight: .medium))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(width: width, height: height)
        .clipShape(RoundedRectangle(cornerRadius: corner ?? min(width, height) * 0.22, style: .continuous))
        .privacySensitive()
        .accessibilityHidden(true)
    }

    private var decoded: UIImage? {
        guard let name, let store = TodayWidgetData.store else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            // The long side is capped, so ask for a bit more to fill the short side of a non-square picture.
            kCGImageSourceThumbnailMaxPixelSize: Int((max(width, height) * displayScale * 1.4).rounded(.up)),
        ]
        guard let source = CGImageSourceCreateWithURL(store.thumbnailURL(named: name) as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: image)
    }
}

/// The short note beside a day's name.
struct DayStatusView: View {
    let status: DayStatus
    var compact = false

    var body: some View {
        switch status {
        case .none:
            EmptyView()
        case .progress, .count:
            Text(status.words).foregroundStyle(.secondary)
        case let .failed(count):
            Text(compact ? String(localized: "\(count) failed") : status.words).fontWeight(.semibold).foregroundStyle(FailureStyle())
        case .done:
            HStack(spacing: 3) {
                PublishedCheck(size: 12)
                Text(status.words).fontWeight(.semibold).foregroundStyle(Post0Design.success)
            }
        case let .more(count):
            Text(compact ? "+\(count)" : status.words).foregroundStyle(.secondary)
        }
    }
}

extension DayStatus {
    var words: String {
        switch self {
        case .none: ""
        case let .progress(posted, total): String(localized: "\(posted) of \(total) posted")
        case let .failed(count): String(localized: "\(count) failed today")
        case .done: String(localized: "Today’s done")
        case let .count(count): String(localized: "\(count) posts")
        case let .more(count): String(localized: "+\(count) more")
        }
    }
}

extension DayLabel {
    var title: String {
        switch self {
        case .today: String(localized: "Today")
        case .tomorrow: String(localized: "Tomorrow")
        }
    }
}

/// "Today" and its note on one line.
struct DayHeader: View {
    let day: DayLabel
    let status: DayStatus
    var compact = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text(day.title).scaledFont(15, weight: .bold)
            Spacer(minLength: 4)
            DayStatusView(status: status, compact: compact)
                .scaledFont(12, weight: .medium)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }
}

extension TodayPlan.Row {
    var spokenState: String {
        switch state {
        case .next, .upcoming: String(localized: "Scheduled")
        case .published: String(localized: "Published")
        case .unconfirmed: String(localized: "Time has passed, not confirmed yet")
        case .failed: String(localized: "Failed")
        }
    }

    func spokenSummary(calendar: Calendar, hidesTitle: Bool) -> String {
        let title = hidesTitle ? String(localized: "Post") : displayTitle
        let time = post.publishTime.formatted(TodayCalendar.timeFormat(in: calendar))
        let channels = post.platforms.map(\.displayName).formatted()
        return "\(title), \(time), \(channels), \(spokenState)"
    }

    var displayTitle: String {
        post.title.isEmpty ? String(localized: "Untitled post") : post.title
    }
}

/// One post as a line: picture, time, title and what became of it.
struct PostRow: View {
    let row: TodayPlan.Row
    let calendar: Calendar
    var thumbnail: CGFloat = 32

    private var isOver: Bool { !row.state.isUpcoming }

    var body: some View {
        HStack(spacing: 8) {
            StoredThumbnail(name: row.post.thumbnail, side: thumbnail).opacity(isOver ? 0.55 : 1)
            Text(row.post.publishTime, format: TodayCalendar.timeFormat(in: calendar))
                .scaledFont(13, weight: isOver ? .regular : .semibold, monospacedDigit: true)
                .fixedSize()
            Text(verbatim: row.displayTitle)
                .scaledFont(13)
                .lineLimit(1)
                .truncationMode(.tail)
                .privacySensitive()
            Spacer(minLength: 4)
            RowOutcome(row: row, size: 18)
        }
        // Concrete colours, not the hierarchical styles: inside a Link those would pick up the tint and turn blue.
        .foregroundStyle(isOver ? Color.secondary : Color.primary)
        .spoken(row, calendar: calendar)
    }
}

/// A check only when the server said published, the word Failed when it failed, and the channels otherwise.
struct RowOutcome: View {
    let row: TodayPlan.Row
    let size: CGFloat

    var body: some View {
        switch row.state {
        case .published:
            PublishedCheck(size: size)
        case .failed:
            Text("Failed").scaledFont(12, weight: .semibold).foregroundStyle(FailureStyle())
        case .next, .upcoming, .unconfirmed:
            ChannelMarks(platforms: row.post.platforms, size: size)
        }
    }
}

/// An empty widget: the hat, a plain sentence and one line on what is next.
struct EmptyDayView: View {
    let empty: EmptyDay
    let calendar: Calendar

    var body: some View {
        VStack(spacing: 3) {
            PostHat(size: 34).padding(.bottom, 2)
            Text(empty.title == .nothingToday ? "Nothing today" : "Nothing tomorrow")
                .scaledFont(15, weight: .semibold)
            detail
                .scaledFont(12, weight: .medium)
                .foregroundStyle(.secondary)
                .frame(maxWidth: 230)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private var detail: some View {
        switch empty.detail {
        case let .next(date):
            Text("Next: tomorrow \(date.formatted(TodayCalendar.timeFormat(in: calendar)))")
        case let .status(status):
            DayStatusView(status: status)
        case .addPost:
            Text("Tap to add a post")
        }
    }
}

/// Shown until the app has written a snapshot: signed out, or not opened since installing.
struct OpenPost0View: View {
    var body: some View {
        VStack(spacing: 3) {
            PostHat(size: 34).padding(.bottom, 2)
            Text("Open Post0").scaledFont(15, weight: .semibold)
            Text("to see your posts here")
                .scaledFont(12, weight: .medium)
                .foregroundStyle(.secondary)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .combine)
    }
}

/// Speaks a drawn post as one sentence, with the day and its note when the widget shows them around it.
/// On a locked phone the title is hidden on screen, so it is left out here too.
private struct SpokenPost: ViewModifier {
    @Environment(\.redactionReasons) private var redactionReasons
    let row: TodayPlan.Row
    let day: DayLabel?
    let status: DayStatus
    let calendar: Calendar

    func body(content: Content) -> some View {
        let summary = row.spokenSummary(calendar: calendar, hidesTitle: redactionReasons.contains(.privacy))
        content
            .accessibilityElement(children: .ignore)
            .accessibilityLabel([day?.title ?? "", summary, status.words].filter { !$0.isEmpty }.joined(separator: ", "))
    }
}

extension View {
    func spoken(_ row: TodayPlan.Row, day: DayLabel? = nil, status: DayStatus = .none, calendar: Calendar) -> some View {
        modifier(SpokenPost(row: row, day: day, status: status, calendar: calendar))
    }
}
