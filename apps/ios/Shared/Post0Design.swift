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
    static let storyAspect: CGFloat = 9.0 / 16.0
}

struct Post0PrimaryButtonStyle: PrimitiveButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        Button(configuration)
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .tint(Post0Design.actionFill)
            .foregroundStyle(isEnabled ? Post0Design.actionText : Color(uiColor: .secondaryLabel))
    }
}

/// An outlined capsule for the alternative to a primary action. The label sets its own height.
struct Post0SecondaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(isEnabled ? Post0Design.ink : Color(uiColor: .secondaryLabel))
            .background(Post0Design.card, in: Capsule())
            .overlay(Capsule().strokeBorder(Post0Design.border))
            .opacity(configuration.isPressed ? 0.6 : 1)
            .contentShape(Capsule())
    }
}

struct ChannelIcon: View {
    let asset: String
    let size: CGFloat

    var body: some View {
        Image(asset)
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .clipShape(RoundedRectangle(cornerRadius: asset == "PlatformYouTube" ? 0 : size * 0.22, style: .continuous))
    }
}
