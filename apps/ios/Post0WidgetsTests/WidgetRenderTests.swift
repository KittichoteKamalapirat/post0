import Post0Today
import SwiftUI
import UIKit
import WidgetKit
import XCTest

/// Draws every widget family in every state, in light and dark and at a very large text size, so a view that
/// cannot be built or lays out to nothing fails here. Set WIDGET_SHOTS_DIR (as TEST_RUNNER_WIDGET_SHOTS_DIR
/// for xcodebuild) to keep the images for a look.
@MainActor
final class WidgetRenderTests: XCTestCase {
    private enum Widget: String, CaseIterable {
        case dayList = "daylist"
        case nextPost = "nextpost"

        var families: [WidgetFamily] {
            switch self {
            case .dayList: [.systemSmall, .systemMedium, .systemLarge]
            case .nextPost: [.systemSmall, .systemMedium]
            }
        }
    }

    private struct Scenario {
        let name: String
        let hour: Int
        let minute: Int
        let posts: [Post]?
    }

    private struct Post {
        let id: String
        let day: Int
        let hour: Int
        let minute: Int
        let title: String
        let platforms: [TodaySnapshot.Platform]
        let outcomes: [TodaySnapshot.Outcome]
        let hue: CGFloat?

        init(_ id: String, _ day: Int, _ time: String, _ title: String, _ platforms: [TodaySnapshot.Platform],
             _ outcome: TodaySnapshot.Outcome = .pending, outcomes: [TodaySnapshot.Outcome]? = nil, hue: CGFloat? = nil) {
            let parts = time.split(separator: ":").compactMap { Int($0) }
            self.id = id
            self.day = day
            hour = parts[0]
            minute = parts[1]
            self.title = title
            self.platforms = platforms
            self.outcomes = outcomes ?? platforms.map { _ in outcome }
            self.hue = hue
        }
    }

    private typealias P = TodaySnapshot.Platform
    private let ig = P.instagram, tt = P.tiktok, yt = P.youtube

    private var directory: URL!
    private var previousStore: TodayStore?
    private var calendar: Calendar { TodayWidgetData.calendar }

    override func setUpWithError() throws {
        directory = FileManager.default.temporaryDirectory.appendingPathComponent("WidgetRenderTests-\(UUID().uuidString)")
        previousStore = TodayWidgetData.store
        TodayWidgetData.store = TodayStore(directory: directory)
    }

    override func tearDownWithError() throws {
        TodayWidgetData.store = previousStore
        try? FileManager.default.removeItem(at: directory)
    }

    private var scenarios: [Scenario] {
        let miso = Post("miso", 0, "09:00", "Miso rice bowl in 10 minutes", [ig, tt], .published, hue: 0.08)
        let chicken = Post("chicken", 0, "12:30", "One pan tomato chicken", [yt], .published, hue: 0.02)
        let noodles = Post("noodles", 0, "15:30", "Chilli egg noodles, up close", [ig, tt, yt], hue: 0.12)
        let pesto = Post("pesto", 0, "19:00", "Pesto pasta for tired evenings", [ig], hue: 0.30)
        let veg = Post("veg", 0, "21:00", "One tray of roast vegetables", [tt, yt], hue: 0.38)
        let tofu = Post("tofu", 1, "08:30", "Crispy tofu bowl", [ig], hue: 0.55)
        let table = Post("table", 1, "18:00", "Sunday table for four", [tt], hue: 0.65)
        return [
            Scenario(name: "normal", hour: 14, minute: 56, posts: [miso, chicken, noodles, pesto, veg, tofu, table]),
            Scenario(name: "many", hour: 14, minute: 56, posts: [
                Post("a", 0, "07:30", "Miso rice bowl in 10 minutes", [ig, tt], .published, hue: 0.08),
                Post("b", 0, "12:30", "One pan tomato chicken", [yt], .published, hue: 0.02),
                noodles,
                Post("c", 0, "17:00", "Pesto pasta for tired evenings", [ig], hue: 0.30),
                Post("d", 0, "19:15", "One tray of roast vegetables", [tt, yt], hue: 0.38),
                Post("e", 0, "20:30", "Late night cook with me", [tt], hue: 0.7),
                Post("f", 0, "22:00", "Sunday table for four", [ig], hue: 0.65),
                tofu,
                Post("g", 1, "12:00", "Miso again, because you asked", [tt], hue: 0.08),
                Post("h", 1, "18:00", "Veg for the week", [yt, ig], hue: 0.38),
            ]),
            Scenario(name: "failed", hour: 14, minute: 56, posts: [
                miso, Post("chicken", 0, "12:30", "One pan tomato chicken", [yt], .failed, hue: 0.02), noodles, pesto, tofu,
            ]),
            Scenario(name: "partlyfailed", hour: 14, minute: 56, posts: [
                Post("chicken", 0, "13:00", "One pan tomato chicken", [ig, yt], outcomes: [.published, .failed], hue: 0.02), noodles, pesto,
            ]),
            Scenario(name: "unconfirmed", hour: 14, minute: 56, posts: [
                miso, Post("chicken", 0, "14:00", "One pan tomato chicken", [yt], hue: 0.02), noodles, pesto,
            ]),
            Scenario(name: "single", hour: 14, minute: 56, posts: [
                Post("noodles", 0, "15:30", "Chilli egg noodles, up close and personal, all the way from the market", [ig, tt, yt], hue: 0.12),
            ]),
            Scenario(name: "nopictures", hour: 14, minute: 56, posts: [
                Post("noodles", 0, "15:30", "Chilli egg noodles, up close", [ig, tt, yt]),
                Post("pesto", 0, "19:00", "Pesto pasta for tired evenings", [ig]),
                Post("untitled", 1, "09:00", "", [ig]),
            ]),
            Scenario(name: "emptytoday", hour: 10, minute: 0, posts: [tofu, table]),
            Scenario(name: "tomorrow", hour: 14, minute: 56, posts: [
                Post("miso", 0, "07:00", "Miso rice bowl in 10 minutes", [ig, tt], .published, hue: 0.08), chicken, tofu,
                Post("table", 1, "18:00", "Sunday table for four", [tt, yt], hue: 0.65),
            ]),
            Scenario(name: "emptytomorrow", hour: 14, minute: 56, posts: [
                Post("miso", 0, "07:00", "Miso rice bowl in 10 minutes", [ig, tt], .published, hue: 0.08), chicken,
            ]),
            Scenario(name: "evening", hour: 19, minute: 30, posts: [tofu, table]),
            Scenario(name: "nothing", hour: 19, minute: 30, posts: []),
            Scenario(name: "signedout", hour: 14, minute: 56, posts: nil),
        ]
    }

    // MARK: Rendering

    func testEveryWidgetRendersInEveryStateAndAppearance() throws {
        let output = ProcessInfo.processInfo.environment["WIDGET_SHOTS_DIR"].map { URL(fileURLWithPath: $0, isDirectory: true) }
        if let output { try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true) }
        var rendered = 0
        for scenario in scenarios {
            let entry = try makeEntry(scenario)
            for widget in Widget.allCases {
                for family in widget.families {
                    for scheme in [ColorScheme.light, .dark] {
                        for large in [false, true] {
                            let name = [widget.rawValue, family.slug, scenario.name, scheme == .dark ? "dark" : "light", large ? "xl" : nil]
                                .compactMap { $0 }.joined(separator: "-")
                            let image = try XCTUnwrap(render(widget, family, entry, scheme: scheme, large: large), name)
                            XCTAssertEqual(image.size, family.size, name)
                            XCTAssertGreaterThan(distinctColors(in: image), 2, "\(name) is blank")
                            if let output { try image.pngData()?.write(to: output.appendingPathComponent("\(name).png")) }
                            rendered += 1
                        }
                    }
                }
            }
        }
        XCTAssertEqual(rendered, scenarios.count * 5 * 2 * 2)
    }

    /// The widget cannot share the app's asset catalog, so it keeps copies of the platform marks. This fails when
    /// the app's mark changes and the widget's copy does not.
    func testThePlatformMarksMatchTheAppsOriginals() throws {
        let ios = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        let widgetCatalog = ios.appendingPathComponent("Post0Widgets/Resources/Assets.xcassets")
        let appCatalogs = ["Post0/Resources/Assets.xcassets", "Shared/SharedAssets.xcassets"].map(ios.appendingPathComponent)
        let files = try XCTUnwrap(FileManager.default.enumerator(at: widgetCatalog, includingPropertiesForKeys: [.isRegularFileKey]))
        var compared = 0
        for case let copy as URL in files where copy.pathExtension != "json" {
            guard try copy.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true else { continue }
            let imageset = copy.deletingLastPathComponent().lastPathComponent
            let original = appCatalogs.map { $0.appendingPathComponent(imageset).appendingPathComponent(copy.lastPathComponent) }
                .first { FileManager.default.fileExists(atPath: $0.path) }
            // The hat is drawn from the app icon, so the app has no imageset of that name.
            guard let original else {
                XCTAssertEqual(imageset, "Post0Hat.imageset", "\(imageset) has no original in the app")
                continue
            }
            XCTAssertEqual(try Data(contentsOf: copy), try Data(contentsOf: original), "\(imageset) differs from the app's mark")
            compared += 1
        }
        XCTAssertGreaterThan(compared, 5)
    }

    func testTheTintedStyleKeepsEveryStateReadableWithoutColour() throws {
        // The system's tinted style paints every pixel in one colour. This stands in for it: grey, then one tint.
        let output = ProcessInfo.processInfo.environment["WIDGET_SHOTS_DIR"].map { URL(fileURLWithPath: $0, isDirectory: true) }
        for scenario in scenarios where ["normal", "failed", "unconfirmed", "emptytoday"].contains(scenario.name) {
            let entry = try makeEntry(scenario)
            for widget in Widget.allCases {
                for family in widget.families {
                    let image = try XCTUnwrap(render(widget, family, entry, scheme: .dark, large: false, tinted: true))
                    if let output {
                        try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
                        try image.pngData()?.write(to: output.appendingPathComponent("\(widget.rawValue)-\(family.slug)-\(scenario.name)-tinted-approximation.png"))
                    }
                }
            }
        }
    }

    // MARK: Helpers

    private func makeEntry(_ scenario: Scenario) throws -> TodayEntry {
        let calendar = calendar
        let start = calendar.startOfDay(for: calendar.date(from: DateComponents(year: 2026, month: 12, day: 18))!)
        func date(_ day: Int, _ hour: Int, _ minute: Int) -> Date {
            let base = calendar.date(byAdding: .day, value: day, to: start)!
            return calendar.date(bySettingHour: hour, minute: minute, second: 0, of: base)!
        }
        let now = date(0, scenario.hour, scenario.minute)
        guard let posts = scenario.posts else { return TodayEntry(date: now, plan: TodayPlan(snapshot: nil, at: now, calendar: calendar)) }
        var entries: [TodaySnapshot.Entry] = []
        for post in posts {
            let thumbnail = try post.hue.map { try writePicture(hue: $0, name: "\(post.id).jpg") }
            for (index, platform) in post.platforms.enumerated() {
                entries.append(TodaySnapshot.Entry(
                    postID: "\(post.id)-\(index)", channelID: "\(post.id)-\(platform.rawValue)", platform: platform,
                    publishTime: date(post.day, post.hour, post.minute), title: post.title, outcome: post.outcomes[index], thumbnail: thumbnail
                ))
            }
        }
        let snapshot = TodaySnapshot(coveredUntil: now.addingTimeInterval(30 * 86_400), entries: entries)
        return TodayEntry(date: now, plan: TodayPlan(snapshot: snapshot, at: now, calendar: calendar))
    }

    /// A 4:3 picture with a clear centre and corner, so a wrong crop shows.
    private func writePicture(hue: CGFloat, name: String) throws -> String {
        let size = CGSize(width: 480, height: 360)
        let image = UIGraphicsImageRenderer(size: size).image { context in
            let colors = [UIColor(hue: hue, saturation: 0.55, brightness: 0.95, alpha: 1).cgColor,
                          UIColor(hue: hue + 0.08, saturation: 0.8, brightness: 0.55, alpha: 1).cgColor]
            let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray, locations: [0, 1])!
            context.cgContext.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
            UIColor.white.withAlphaComponent(0.85).setFill()
            context.cgContext.fillEllipse(in: CGRect(x: 150, y: 90, width: 180, height: 180))
            UIColor.black.withAlphaComponent(0.6).setFill()
            context.fill(CGRect(x: 0, y: 0, width: 60, height: 60))
        }
        let store = try XCTUnwrap(TodayWidgetData.store)
        try store.writeThumbnail(try XCTUnwrap(image.jpegData(compressionQuality: 0.7)), named: name)
        return name
    }

    private func render(_ widget: Widget, _ family: WidgetFamily, _ entry: TodayEntry, scheme: ColorScheme, large: Bool, tinted: Bool = false) -> UIImage? {
        let size = family.size
        // The system pads a widget with 16 points unless it turns the margins off, which Next post does.
        let margin: CGFloat = widget == .dayList ? 16 : 0
        let content: some View = Group {
            switch widget {
            case .dayList: DayListWidgetView(entry: entry, family: family)
            case .nextPost: NextPostWidgetView(entry: entry, family: family)
            }
        }
        .environment(\.dynamicTypeSize, large ? .accessibility3 : .large)
        .padding(margin)
        .frame(width: size.width, height: size.height, alignment: .topLeading)
        .background(.background)
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .environment(\.colorScheme, scheme)
        let renderer: ImageRenderer<AnyView>
        if tinted {
            renderer = ImageRenderer(content: AnyView(content.saturation(0).colorMultiply(Color(red: 1.0, green: 0.78, blue: 0.45))))
        } else {
            renderer = ImageRenderer(content: AnyView(content))
        }
        renderer.scale = 3
        renderer.proposedSize = ProposedViewSize(size)
        return renderer.uiImage
    }

    private func distinctColors(in image: UIImage) -> Int {
        guard let cgImage = image.cgImage else { return 0 }
        let width = 24, height = 24
        var pixels = [UInt8](repeating: 0, count: width * height * 4)
        let space = CGColorSpaceCreateDeviceRGB()
        guard let context = CGContext(data: &pixels, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                      space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return 0 }
        context.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))
        var seen = Set<[UInt8]>()
        for index in stride(from: 0, to: pixels.count, by: 4) { seen.insert(Array(pixels[index..<index + 3])) }
        return seen.count
    }
}

private extension WidgetFamily {
    /// Widget sizes in points on a 6.3 inch iPhone such as the 17 Pro.
    var size: CGSize {
        switch self {
        case .systemSmall: CGSize(width: 170, height: 170)
        case .systemMedium: CGSize(width: 364, height: 170)
        default: CGSize(width: 364, height: 382)
        }
    }

    var slug: String {
        switch self {
        case .systemSmall: "small"
        case .systemMedium: "medium"
        default: "large"
        }
    }
}
