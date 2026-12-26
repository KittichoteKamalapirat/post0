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
    var dimmed = false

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
        .frame(width: 56, height: 56)
        .clipShape(Circle())
        .opacity(dimmed ? 0.48 : 1)
        .overlay {
            if selected { Circle().stroke(Post0Design.ink, lineWidth: 2).padding(-3) }
        }
        .overlay(alignment: .bottomTrailing) {
            ChannelIcon(asset: channel.provider.badgeAssetName, size: 19)
                .padding(2)
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.fieldRadius / 2, style: .continuous))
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
            ChannelAvatar(channel: channel, selected: selected, dimmed: !selected)
            Text(channel.label)
                .font(.caption.weight(selected ? .bold : .medium))
                .foregroundStyle(selected ? Post0Design.ink : Post0Design.muted)
                .multilineTextAlignment(.center)
                .lineLimit(2)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 4)
        .contentShape(Rectangle())
    }
}

extension ChannelTile {
    static let gridSpacing: CGFloat = 16

    static func columns(cellWidth: CGFloat) -> [GridItem] {
        [GridItem(.adaptive(minimum: max(60, cellWidth)), spacing: 4)]
    }
}

/// Channels as tiles the person taps to choose, for screens that do not reorder them.
struct ChannelTileGrid: View {
    let channels: [ChannelSummary]
    let selected: Set<String>
    let onToggle: (ChannelSummary, Bool) -> Void
    @ScaledMetric(relativeTo: .caption) private var cellWidth: CGFloat = 62

    var body: some View {
        LazyVGrid(columns: ChannelTile.columns(cellWidth: cellWidth), spacing: ChannelTile.gridSpacing) {
            ForEach(channels) { channel in
                let isOn = selected.contains(channel.id)
                Button { onToggle(channel, !isOn) } label: {
                    ChannelTile(channel: channel, selected: isOn)
                }
                .buttonStyle(.plain)
                .accessibilityRepresentation {
                    Toggle("\(channel.provider.displayName) channel \(channel.name)", isOn: Binding(
                        get: { isOn }, set: { onToggle(channel, $0) }
                    ))
                    .accessibilityIdentifier("channelTile.\(channel.id)")
                }
            }
        }
    }
}
