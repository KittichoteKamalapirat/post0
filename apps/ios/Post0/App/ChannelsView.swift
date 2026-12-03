import SwiftUI

/// The Channels tab: the same place as Channels on the web, listing every
/// connected account with its status and a way to connect another.
struct ChannelsView: View {
    let accounts: [ConnectedAccount]
    let onConnect: () -> Void
    let onRefresh: () async -> Void

    var body: some View {
        List {
            header
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 14, leading: 22, bottom: 10, trailing: 22))

            if accounts.isEmpty {
                emptyChannels
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 8, leading: 22, bottom: 8, trailing: 22))
            } else {
                ForEach(accounts) { account in
                    Group {
                        if account.availability == .reconnectRequired {
                            Button(action: onConnect) { ChannelRow(account: account) }
                                .buttonStyle(.plain)
                                .accessibilityHint("Opens Post0 to reconnect this channel")
                        } else {
                            ChannelRow(account: account)
                        }
                    }
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: 22, bottom: 6, trailing: 22))
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Post0Design.canvas.ignoresSafeArea())
        .refreshable { await onRefresh() }
        .accessibilityIdentifier("channelsList")
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 7) {
                Text("YOUR WORKSPACE")
                    .font(.caption.weight(.bold))
                    .tracking(2)
                    .foregroundStyle(.secondary)
                Text("Channels")
                    .font(.system(size: 34, weight: .bold, design: .rounded))
                    .tracking(-1)
                Text("The accounts Post0 can publish to.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Button(action: onConnect) {
                HStack {
                    Label("Connect a channel", systemImage: "plus")
                    Spacer()
                    Image(systemName: "arrow.right")
                }
                .font(.body.weight(.semibold))
                .foregroundStyle(Post0Design.actionText)
                .padding(.horizontal, 20)
                .frame(minHeight: 56)
                .background(Post0Design.actionFill, in: RoundedRectangle(cornerRadius: 15))
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("connectAccountButton")
        }
        .padding(.top, 14)
        .padding(.bottom, 9)
    }

    private var emptyChannels: some View {
        VStack(spacing: 12) {
            SeagullMascot(pose: .flying, size: 160)
            Text("No channels yet")
                .font(.title3.weight(.bold))
            Text("Connect Instagram, TikTok, YouTube and more to start posting.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).stroke(Post0Design.border))
        .accessibilityIdentifier("channelsEmpty")
    }
}

private struct ChannelRow: View {
    let account: ConnectedAccount

    var body: some View {
        HStack(spacing: 14) {
            avatar
            VStack(alignment: .leading, spacing: 3) {
                Text(verbatim: account.displayName)
                    .font(.body.weight(.medium))
                    .lineLimit(1)
                Text(verbatim: account.provider.displayName)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Spacer(minLength: 8)
            Label(statusLabel, systemImage: statusSymbol)
                .labelStyle(.titleAndIcon)
                .font(.caption.weight(.semibold))
                .foregroundStyle(statusColor)
                .multilineTextAlignment(.trailing)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Post0Design.border))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("channel.\(account.id.rawValue)")
    }

    private var avatar: some View {
        ZStack(alignment: .bottomTrailing) {
            AsyncImage(url: account.profileImageURL) { phase in
                if case .success(let image) = phase {
                    image.resizable().scaledToFill()
                } else {
                    Image(systemName: "person.crop.square.fill")
                        .resizable()
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(width: 48, height: 48)
            .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))

            Image(account.provider.badgeAssetName)
                .resizable()
                .scaledToFit()
                .frame(width: 22, height: 22)
                .clipShape(RoundedRectangle(cornerRadius: 5.5, style: .continuous))
                .offset(x: 5, y: 5)
        }
        .frame(width: 54, height: 54, alignment: .topLeading)
        .accessibilityHidden(true)
    }

    private var statusLabel: String {
        switch account.availability {
        case .ready: "Connected"
        case .reconnectRequired: "Reconnect"
        case .unavailable: "Unavailable"
        }
    }

    private var statusSymbol: String {
        switch account.availability {
        case .ready: "checkmark.circle.fill"
        case .reconnectRequired: "arrow.triangle.2.circlepath"
        case .unavailable: "exclamationmark.circle"
        }
    }

    private var statusColor: Color {
        switch account.availability {
        case .ready: Color(red: 0.13, green: 0.48, blue: 0.33)
        case .reconnectRequired: Post0Design.accent
        case .unavailable: .secondary
        }
    }
}
