import SwiftUI

/// The Inspiration tab: videos saved from Instagram, TikTok and YouTube to borrow ideas from.
struct InspirationView: View {
    let library: InspirationLibrary
    let channels: [ChannelSummary]
    let bottomInset: CGFloat
    @State private var selected: Inspiration?

    private let columns = [GridItem(.flexible(), spacing: 12, alignment: .top), GridItem(.flexible(), alignment: .top)]
    private let platforms: [Provider] = [.instagram, .tiktok, .youtube]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                filterChips
                if let channel = channels.first(where: { $0.id == library.filter.channelID }) {
                    channelCapsule(channel)
                }
                content
            }
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 16)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .contentMargins(.bottom, bottomInset, for: .scrollContent)
        .accessibilityIdentifier("inspirationLibrary")
        .refreshable { await library.reload() }
        .task { await library.refreshOnAppear() }
        .overlay(alignment: .bottomLeading) { banner }
        .sheet(item: $selected) { item in
            InspirationDetailSheet(library: library, channels: channels, id: item.id)
        }
    }

    private var filterChips: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                chip("All", id: "all", selected: library.filter.provider == nil) { $0.provider = nil }
                chip("Not used yet", id: "unused", selected: library.filter.unusedOnly) { $0.unusedOnly.toggle() }
                ForEach(platforms, id: \.self) { provider in
                    chip(provider.displayName, id: provider.rawValue, selected: library.filter.provider == provider) {
                        $0.provider = provider
                    }
                }
            }
            .padding(.horizontal, Post0Design.pagePadding)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -Post0Design.pagePadding)
    }

    private func chip(_ title: String, id: String, selected: Bool, change: @escaping (inout InspirationFilter) -> Void) -> some View {
        Button {
            var filter = library.filter
            change(&filter)
            Task { await library.apply(filter) }
        } label: {
            Text(title).filterChip(selected: selected)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier("inspirationFilter.\(id)")
    }

    private func channelCapsule(_ channel: ChannelSummary) -> some View {
        HStack(spacing: 0) {
            Text(channel.name).lineLimit(1).padding(.leading, 16)
            Button {
                var filter = library.filter
                filter.channelID = nil
                Task { await library.apply(filter) }
            } label: {
                Image(systemName: "xmark").font(.caption.bold()).frame(width: 44, height: 44)
            }
            .accessibilityLabel("Clear channel filter")
        }
        .font(.subheadline.weight(.medium))
        .frame(minHeight: 44)
        .background(Post0Design.quietFill, in: Capsule())
    }

    @ViewBuilder
    private var content: some View {
        switch library.phase {
        case .loading:
            skeleton
        case .failed:
            VStack(spacing: 18) {
                PostsPlaceholder(title: "Couldn’t load your videos",
                                 detail: "Check your connection, then try again or pull down to refresh.",
                                 pose: .standing)
                TryAgainButton(identifier: "inspirationRetry") { Task { await library.reload() } }
            }
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("inspirationFailure")
        case .loaded where library.items.isEmpty:
            Group {
                if library.filter.isActive {
                    PostsPlaceholder(title: "No matches", detail: "Try another filter.")
                } else {
                    PostsPlaceholder(title: "Nothing saved yet",
                                     detail: "Share a video to Post0, or tap + to paste a link.")
                }
            }
            .accessibilityIdentifier("inspirationEmpty")
        case .loaded:
            grid
        }
    }

    private var grid: some View {
        VStack(spacing: 18) {
            LazyVGrid(columns: columns, spacing: 20) {
                ForEach(library.items) { item in
                    InspirationCard(item: item, note: library.unsyncedNotes[item.id] ?? item.note) { selected = item }
                        .onAppear {
                            if item.id == library.items.last?.id, !library.loadMoreFailed {
                                Task { await library.loadMore() }
                            }
                        }
                }
            }
            if library.isLoadingMore {
                ProgressView().frame(minHeight: 44)
            } else if library.loadMoreFailed {
                TryAgainButton(identifier: "inspirationLoadMoreRetry") { Task { await library.loadMore() } }
            }
        }
    }

    private var skeleton: some View {
        LazyVGrid(columns: columns, spacing: 20) {
            ForEach(0..<6, id: \.self) { _ in
                VStack(alignment: .leading, spacing: 9) {
                    RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous)
                        .aspectRatio(InspirationCover.aspectRatio, contentMode: .fit)
                    Capsule().frame(height: 14)
                    Capsule().frame(width: 80, height: 12)
                }
                .foregroundStyle(.black.opacity(0.065))
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Loading saved videos")
        .accessibilityIdentifier("inspirationLoading")
    }

    @ViewBuilder
    private var banner: some View {
        if let banner = library.banner {
            HStack(spacing: 8) {
                Text(banner.message).font(.subheadline).lineLimit(3).padding(.vertical, 10)
                if banner.undo != nil {
                    Button("Undo") { Task { await library.undoRemoval() } }
                        .font(.subheadline.weight(.bold))
                        .frame(minWidth: 44, minHeight: 44)
                        .accessibilityIdentifier("inspirationUndoRemove")
                }
            }
            .padding(.leading, 16)
            .padding(.trailing, 4)
            .foregroundStyle(.white)
            .background(Post0Design.ink, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .padding(.leading, Post0Design.pagePadding)
            .padding(.trailing, Post0Design.pagePadding + 56 + 12)
            .padding(.bottom, 10)
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("inspirationBanner")
        }
    }
}

/// The filter button at the trailing edge of the workspace header on the Inspiration tab.
struct InspirationChannelMenu: View {
    let library: InspirationLibrary
    let channels: [ChannelSummary]

    var body: some View {
        let choice = Binding(
            get: { library.filter.channelID },
            set: { id in
                var filter = library.filter
                filter.channelID = id
                Task { await library.apply(filter) }
            }
        )
        Menu {
            Picker("Channel", selection: choice) {
                Text("All channels").tag(String?.none)
                ForEach(channels) { channel in
                    Text("\(channel.name) · \(channel.provider.displayName)").tag(String?.some(channel.id))
                }
            }
        } label: {
            Image(systemName: library.filter.channelID == nil
                  ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                .frame(width: 44, height: 44)
        }
        .accessibilityLabel("Filter channels")
        .accessibilityValue(channels.first { $0.id == library.filter.channelID }?.name ?? "All channels")
        .accessibilityIdentifier("filterInspirationChannels")
    }
}

private struct InspirationCard: View {
    let item: Inspiration
    let note: String?
    let onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 9) {
                InspirationCover(item: item)
                    .overlay(alignment: .topTrailing) {
                        if item.isUsed {
                            Label("Used", systemImage: "checkmark")
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(.white, in: Capsule())
                                .padding(10)
                        }
                    }
                HStack(alignment: .top, spacing: 9) {
                    if let provider = item.provider { ChannelIcon(asset: provider.badgeAssetName, size: 30) }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.displayTitle).font(.subheadline.weight(.semibold)).lineLimit(2)
                        if let creator = item.creatorName {
                            Text(creator).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                        }
                        if let note, !note.isEmpty {
                            Text(note).font(.caption).lineLimit(2).padding(.top, 2)
                        }
                    }
                    .multilineTextAlignment(.leading)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel(accessibilityLabel)
        .accessibilityIdentifier("inspirationCard.\(item.id)")
    }

    private var accessibilityLabel: String {
        [item.displayTitle, item.creatorName, item.provider?.displayName, item.isUsed ? "Used" : nil]
            .compactMap { $0 }.joined(separator: ", ")
    }
}

/// A video's cover, or a quiet tile with its platform mark when there is none.
struct InspirationCover: View {
    static let aspectRatio: CGFloat = 4.0 / 5.0
    let item: Inspiration
    var radius = Post0Design.cardRadius
    var showsLabel = true

    var body: some View {
        Color.clear
            .aspectRatio(Self.aspectRatio, contentMode: .fit)
            .overlay {
                if let cover = item.cover {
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
                if let provider = item.provider { ChannelIcon(asset: provider.badgeAssetName, size: showsLabel ? 34 : 24) }
                if showsLabel { Text("No preview").font(.caption).foregroundStyle(.secondary) }
            }
        }
    }
}
