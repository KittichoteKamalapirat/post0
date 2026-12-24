import SwiftUI

struct WelcomeArtwork: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scene
    @State private var start = Date()

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: reduceMotion || scene != .active)) { tick in
            UnfoldArtwork(elapsed: reduceMotion ? 3.6 : max(0, tick.date.timeIntervalSince(start)))
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

private struct UnfoldArtwork: View {
    let elapsed: Double

    private var time: Double { elapsed.truncatingRemainder(dividingBy: 6) }
    private var alternate: Bool { Int(elapsed / 6).isMultiple(of: 2) == false }
    private var progress: Double {
        ease((time - 0.55) / 1.15) - ease((time - 4.65) / 1.2)
    }

    private func ease(_ value: Double) -> Double {
        let x = min(1, max(0, value))
        return x * x * (3 - 2 * x)
    }

    var body: some View {
        GeometryReader { bounds in
            ZStack {
                artwork
                    .frame(width: 340, height: 305)
                    .scaleEffect(min(bounds.size.width / 340, bounds.size.height / 305))
            }
            .frame(width: bounds.size.width, height: bounds.size.height)
        }
    }

    private var artwork: some View {
        ZStack {
            ForEach(Array(Provider.allCases.enumerated()), id: \.element) { index, provider in
                destination(index, provider: provider)
            }
            stack
        }
    }

    private func destination(_ index: Int, provider: Provider) -> some View {
        let origin = CGPoint(x: 170, y: 152)
        let angle = Double(index) * 2 * .pi / Double(Provider.allCases.count) - .pi / 2
        let point = CGPoint(x: origin.x + 143 * cos(angle), y: origin.y + 126 * sin(angle))
        let delay = 1.5 + Double(index) * 0.125
        let arrival = time - delay - 0.85
        let bounce = sin(.pi * ease((arrival + 0.1) / 0.38))
        let reveal = ease((progress - 0.36) / 0.64)
        let diameter: CGFloat = 47
        return ZStack {
            route(from: origin, to: point, delay: delay, duration: 0.85)
            ChannelIcon(asset: provider.badgeAssetName, size: diameter * 0.54)
                .frame(width: diameter, height: diameter)
                .background(Post0Design.card, in: Circle())
                .overlay(Circle().strokeBorder(.black.opacity(0.055)))
                .shadow(color: .black.opacity(0.12), radius: 6, y: 4)
                .overlay(alignment: .bottomTrailing) {
                    Image(systemName: "checkmark.circle.fill")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(Post0Design.card, Post0Design.connected)
                        .background(Post0Design.card, in: Circle())
                        .scaleEffect(ease(arrival / 0.22) * (1 - ease((time - 4.35) / 0.4)))
                }
                .scaleEffect((0.55 + 0.45 * reveal) * (1 + 0.14 * bounce))
                .position(point)
        }
        .opacity(reveal)
    }

    private func route(from start: CGPoint, to end: CGPoint, delay: Double, duration: Double) -> some View {
        let path = Path { p in
            p.move(to: start)
            p.addLine(to: end)
        }
        let t = (time - delay) / duration
        return ZStack {
            path.stroke(.black.opacity(0.13), lineWidth: 1.4)
            path.trim(from: ease(t - 0.32), to: ease(t))
                .stroke(Post0Design.ink, style: StrokeStyle(lineWidth: 2.4, lineCap: .round))
        }
    }

    private var stack: some View {
        let spread = 1 - progress
        return ZStack {
            ForEach([-1, 1], id: \.self) { side in
                cover(side, width: 95 + 23 * spread)
                    .rotationEffect(.degrees(Double(side) * (5 + 8 * spread)))
                    .offset(x: Double(side) * (6 + 82 * spread), y: 8 * spread)
                    .opacity(1 - ease((progress - 0.6) / 0.4))
            }
            cover(0, width: 101 + 39 * spread)
                .rotationEffect(.degrees(-3 * progress))
            SeagullMascot(pose: .flying, size: 46 + 39 * spread)
                .rotationEffect(.degrees(10 - 18 * sin(.pi * progress)))
                .offset(x: 51 + 54 * spread, y: -122 + 3 * spread - 9 * sin(.pi * progress))
        }
    }

    private func cover(_ side: Int, width: CGFloat) -> some View {
        let first = side == 0 ? "DishKimchiSoup" : side < 0 ? "DishCurryPot" : "DishTomYumShrimp"
        let second = side == 0 ? "DishChristmasSoup" : side < 0 ? "DishSakuraSoup" : "DishMushroomMeatball"
        let mix = ease((time - 5.35) / 0.65)
        let shape = RoundedRectangle(cornerRadius: width * 0.16, style: .continuous)
        return Post0Design.card
            .frame(width: width, height: width / Post0Design.storyAspect)
            .overlay {
                ZStack {
                    Image(first).resizable().scaledToFill()
                    Image(second).resizable().scaledToFill().opacity(alternate ? 1 - mix : mix)
                }
            }
            .clipShape(shape)
            .overlay(shape.strokeBorder(Post0Design.card, lineWidth: 4))
            .shadow(color: .black.opacity(0.16), radius: 9, y: 6)
            .overlay(alignment: .bottom) {
                if progress < 0.4 {
                    ChannelIcon(asset: side == 0 ? "PlatformTikTok" : side < 0 ? "PlatformInstagram" : "PlatformYouTube", size: 23)
                        .frame(width: 39, height: 39)
                        .background(Post0Design.card, in: Circle())
                        .shadow(color: .black.opacity(0.1), radius: 5, y: 3)
                        .offset(x: CGFloat(side) * 25, y: 12)
                        .opacity(1 - ease(progress / 0.4))
                }
            }
    }
}
