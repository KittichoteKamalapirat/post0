import SwiftUI

/// Shared SwiftUI roles. See apps/ios/DESIGN.md for usage and exceptions.
enum Post0Design {
    static let ink = Color(white: 0.13)
    static let canvas = Color(red: 0.987, green: 0.984, blue: 0.976)  // Same as the LaunchBackground colour asset.
    static let card = Color.white
    static let border = Color(white: 0.90)
    static let muted = ink.opacity(0.72)
    static let quietFill = ink.opacity(0.075)
    static let selectedFill = ink.opacity(0.055)
    static let actionFill = ink
    static let actionText = Color.white
    /// Every disabled filled or outlined action, so one look means "not yet".
    static let disabledFill = quietFill
    static let disabledText = ink.opacity(0.4)

    // Status and provider colors never serve as the interaction tint.
    static let instagram = Color(red: 0.77, green: 0.19, blue: 0.67)
    static let tiktok = Color(red: 0, green: 0.61, blue: 0.63)
    static let youtube = Color(red: 0.94, green: 0.14, blue: 0.18)
    static let scheduled = Color(red: 0.19, green: 0.36, blue: 0.65)
    static let attention = Color(red: 0.61, green: 0.33, blue: 0.07)
    static let success = Color(red: 0, green: 188 / 255, blue: 125 / 255)
    static let connected = success
    static let failure = Color(red: 0.72, green: 0.12, blue: 0.21)
    /// The failure tone on a dark surface, where `failure` falls below readable contrast.
    static let failureOnDark = Color(red: 0.96, green: 0.40, blue: 0.47)

    static let touchTarget: CGFloat = 44
    static let actionHeight: CGFloat = 52
    static let pagePadding: CGFloat = 20
    static let cardRadius: CGFloat = 18
    static let heroRadius: CGFloat = 24
    /// Text fields, editors and small surfaces inside a card, such as thumbnails and choice chips.
    static let fieldRadius: CGFloat = 12
    /// How far a pinned bar's edge fades into the content that scrolls under it.
    static let scrollFade: CGFloat = 16
    /// The YouTube mark is never drawn shorter than this (Google's branding rule). Its artwork is 1.42:1.
    static let youtubeMinHeight: CGFloat = 20
    static let youtubeAspect: CGFloat = 234.67 / 165.33
    static let storyAspect: CGFloat = 9.0 / 16.0
}

/// The filled capsule for the main action on a screen: full width, `actionHeight` tall.
struct Post0PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
            .foregroundStyle(isEnabled ? Post0Design.actionText : Post0Design.disabledText)
            .background(isEnabled ? Post0Design.actionFill : Post0Design.disabledFill, in: Capsule())
            .opacity(configuration.isPressed ? 0.8 : 1)
            .contentShape(Capsule())
    }
}

/// The outlined capsule for the alternative to a primary action: full width, `actionHeight` tall.
struct Post0SecondaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
            .foregroundStyle(isEnabled ? Post0Design.ink : Post0Design.disabledText)
            .background(isEnabled ? Post0Design.card : Post0Design.disabledFill, in: Capsule())
            .overlay(Capsule().strokeBorder(Post0Design.border))
            .opacity(configuration.isPressed ? 0.6 : 1)
            .contentShape(Capsule())
    }
}

extension View {
    /// The one text field shape: card fill, border stroke, `fieldRadius` continuous corners. The caller sets padding.
    func post0Field() -> some View {
        let shape = RoundedRectangle(cornerRadius: Post0Design.fieldRadius, style: .continuous)
        return background(Post0Design.card, in: shape).overlay(shape.strokeBorder(Post0Design.border))
    }

    /// A custom bar pinned above or below scrolling content. Canvas sits behind it so nothing shows through,
    /// and its inner edge fades over `scrollFade` so the content does not end in a hard clip.
    func post0PinnedBar(_ edge: VerticalEdge) -> some View {
        let top = edge == .top
        return background {
            Post0Design.canvas
                .ignoresSafeArea(edges: top ? .top : .bottom)
                .overlay(alignment: top ? .bottom : .top) {
                    LinearGradient(
                        colors: [Post0Design.canvas, Post0Design.canvas.opacity(0)],
                        startPoint: top ? .top : .bottom,
                        endPoint: top ? .bottom : .top
                    )
                    .frame(height: Post0Design.scrollFade)
                    .offset(y: top ? Post0Design.scrollFade : -Post0Design.scrollFade)
                    .allowsHitTesting(false)
                }
        }
    }

    /// The system navigation bar on every pushed or sheet screen: an opaque canvas bar.
    /// Pass `false` where the screen has no bar of its own, such as an onboarding step.
    func post0NavigationBar(_ visible: Bool = true) -> some View {
        toolbarBackground(Post0Design.canvas, for: .navigationBar)
            .toolbarBackground(visible ? .visible : .automatic, for: .navigationBar)
    }
}

/// A platform mark. Square artwork gets 22% continuous corners. The YouTube mark keeps its own shape,
/// is never clipped or faded, and is `size` wide unless that would make it shorter than `youtubeMinHeight`, in which case it grows wider.
struct ChannelIcon: View {
    let asset: String
    let size: CGFloat

    var body: some View {
        if asset == "PlatformYouTube" {
            let height = max(size / Post0Design.youtubeAspect, Post0Design.youtubeMinHeight)
            Image(asset)
                .resizable()
                .scaledToFit()
                .frame(width: height * Post0Design.youtubeAspect, height: height)
        } else {
            Image(asset)
                .resizable()
                .scaledToFit()
                .frame(width: size, height: size)
                .clipShape(RoundedRectangle(cornerRadius: size * 0.22, style: .continuous))
        }
    }
}
