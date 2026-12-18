import SwiftUI

/// A video's cover, or a quiet tile with its platform mark when there is none.
struct InspirationCover: View {
    static let aspectRatio: CGFloat = 4.0 / 5.0
    let cover: URL?
    let provider: Provider?
    var radius = Post0Design.cardRadius
    var showsLabel = true

    var body: some View {
        Color.clear
            .aspectRatio(Self.aspectRatio, contentMode: .fit)
            .overlay {
                if let cover {
                    AsyncImage(url: cover) { phase in
                        switch phase {
                        case .success(let image): image.resizable().scaledToFill()
                        case .failure: placeholder
                        default: Post0Design.quietFill
                        }
                    }
                } else {
                    placeholder
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
            .accessibilityHidden(true)
    }

    private var placeholder: some View {
        ZStack {
            Post0Design.quietFill
            VStack(spacing: 8) {
                if let provider { ChannelIcon(asset: provider.badgeAssetName, size: showsLabel ? 34 : 24) }
                if showsLabel { Text("No preview").font(.caption).foregroundStyle(.secondary) }
            }
        }
    }
}

/// A video as one row: a small cover, its title and creator, and its platform.
struct InspirationSummaryRow: View {
    let cover: URL?
    let provider: Provider?
    let title: String
    let subtitle: String

    var body: some View {
        HStack(spacing: 12) {
            InspirationCover(cover: cover, provider: provider, radius: 10, showsLabel: false).frame(width: 60)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold)).lineLimit(2)
                Text(subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let provider { ChannelIcon(asset: provider.badgeAssetName, size: 30) }
        }
        .accessibilityElement(children: .combine)
    }
}
