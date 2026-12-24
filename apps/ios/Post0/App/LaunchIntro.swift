import SwiftUI
import UIKit

/// The seagull-to-hat logo intro shown at cold start while the session restores.
/// The frames are the traced vector animation in docs/brand/logo-intro, stored in the
/// `LaunchIntro` data asset as little-endian Int16 values:
/// width, height, frame count, then per frame a subpath count and per subpath
/// a segment count, the start point and six control values per cubic segment.
enum LaunchIntro {
    static let fps = 48.0
    static let canvasSize = CGSize(width: 1344, height: 768)
    static let frames: [Path] = load()

    static var duration: Double { Double(frames.count) / fps }

    private static func load() -> [Path] {
        guard let data = NSDataAsset(name: "LaunchIntro")?.data else { return [] }
        return data.withUnsafeBytes { raw -> [Path] in
            let values = raw.bindMemory(to: Int16.self)
            var index = 0
            func next() -> CGFloat? {
                guard index < values.count else { return nil }
                defer { index += 1 }
                return CGFloat(Int16(littleEndian: values[index]))
            }
            guard next() != nil, next() != nil, let count = next() else { return [] }
            var frames: [Path] = []
            frames.reserveCapacity(Int(count))
            for _ in 0..<Int(count) {
                guard let subpaths = next() else { return [] }
                var path = Path()
                for _ in 0..<Int(subpaths) {
                    guard let segments = next(), let x = next(), let y = next() else { return [] }
                    path.move(to: CGPoint(x: x, y: y))
                    for _ in 0..<Int(segments) {
                        guard let c1x = next(), let c1y = next(), let c2x = next(),
                              let c2y = next(), let px = next(), let py = next() else { return [] }
                        path.addCurve(to: CGPoint(x: px, y: py),
                                      control1: CGPoint(x: c1x, y: c1y),
                                      control2: CGPoint(x: c2x, y: c2y))
                    }
                    path.closeSubpath()
                }
                frames.append(path)
            }
            return frames
        }
    }
}

/// Plays the intro once, then holds the hat logo. Calls `onFinish` when the last frame
/// is reached, right away under Reduce Motion, or when tapped.
struct LaunchIntroView: View {
    let onFinish: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start = Date()
    @State private var finished = false

    var body: some View {
        TimelineView(.animation(paused: finished)) { timeline in
            Canvas { context, size in
                let frames = LaunchIntro.frames
                guard !frames.isEmpty else { return }
                let elapsed = timeline.date.timeIntervalSince(start)
                let index = finished ? frames.count - 1 : min(frames.count - 1, max(0, Int(elapsed * LaunchIntro.fps)))
                let box = LaunchIntro.canvasSize
                let scale = min(size.width / box.width, size.height / box.height)
                context.translateBy(x: (size.width - box.width * scale) / 2, y: (size.height - box.height * scale) / 2)
                context.scaleBy(x: scale, y: scale)
                context.fill(frames[index], with: .color(.black), style: FillStyle(eoFill: true))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Post0Design.canvas.ignoresSafeArea())
        .contentShape(Rectangle())
        .onTapGesture(perform: finish)
        .accessibilityElement()
        .accessibilityLabel("Post0")
        .accessibilityIdentifier("launchIntro")
        .task {
            if reduceMotion || LaunchIntro.frames.isEmpty {
                finish()
                return
            }
            start = Date()
            try? await Task.sleep(for: .seconds(LaunchIntro.duration))
            finish()
        }
    }

    private func finish() {
        guard !finished else { return }
        finished = true
        onFinish()
    }
}
