import SwiftUI

/// The non-secret facts about a connected channel that every screen needs to draw its tile.
struct ChannelSummary: Codable, Equatable, Hashable, Identifiable, Sendable {
    let id: String
    let name: String
    let provider: Provider
    let pictureURL: URL?

    var label: String {
        name.split(whereSeparator: \.isWhitespace).first.map(String.init) ?? provider.displayName
    }
}

struct ChannelAvatar: View {
    let channel: ChannelSummary
    let selected: Bool

    var body: some View {
        AsyncImage(url: channel.pictureURL) { phase in
            if case .success(let image) = phase {
                image.resizable().scaledToFill()
            } else {
                ZStack {
                    Circle().fill(Post0Design.quietFill)
                    Text(String(channel.label.prefix(1))).font(.headline)
                }
            }
        }
        .frame(width: 50, height: 50)
        .clipShape(Circle())
        .overlay {
            if selected { Circle().stroke(Post0Design.ink, lineWidth: 2).padding(-3) }
        }
        .overlay(alignment: .bottomTrailing) {
            ChannelIcon(asset: channel.provider.badgeAssetName, size: 19)
                .padding(1.5)
                .background(.white, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                .offset(x: 2, y: 2)
        }
        .accessibilityHidden(true)
    }
}

/// One channel as a selectable tile. The caller owns the button and its accessibility.
struct ChannelTile: View {
    let channel: ChannelSummary
    let selected: Bool

    var body: some View {
        VStack(spacing: 8) {
            ChannelAvatar(channel: channel, selected: selected)
                .opacity(selected ? 1 : 0.48)
            Text(channel.label)
                .font(.caption.weight(selected ? .bold : .medium))
                .foregroundStyle(selected ? Post0Design.ink : Post0Design.muted)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 4)
        .contentShape(Rectangle())
    }
}
