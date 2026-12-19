import SwiftUI

struct ShareRootView: View {
    let model: ShareModel
    let cancel: () -> Void
    let done: () -> Void

    var body: some View {
        Group {
            switch model.stage {
            case .reading:
                ShareFrame(title: "Inspiration", cancel: cancel) { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
            case .editing, .saving:
                ShareEditor(model: model, cancel: cancel)
            case .saved(.saved):
                status("checkmark.circle.fill", "Saved", "Find it in Inspiration.", color: Post0Design.success, opens: true)
            case .saved(.updated):
                status("checkmark.circle.fill", "Updated", "Find it in Inspiration.", color: Post0Design.success, opens: true)
            case .saved(.onThisPhone):
                status("clock", "Saved on this iPhone",
                       "You are offline. Post0 will sync it the next time you open it while online.", opens: true)
            case .signedOut:
                status("person", "Sign in to Post0", "Open Post0 and sign in, then share the video again.",
                       opens: true, closeTitle: "Cancel", close: cancel)
            case .unsupported(let message):
                status("exclamationmark.circle", "Can’t save this link", message, opens: false)
            }
        }
        .background(Post0Design.canvas.ignoresSafeArea())
        .foregroundStyle(Post0Design.ink)
        .preferredColorScheme(.light)
    }

    private func status(_ symbol: String, _ title: String, _ message: String, color: Color = Post0Design.ink,
                        opens: Bool, closeTitle: String = "Done", close: (() -> Void)? = nil) -> some View {
        ShareStatus(symbol: symbol, color: color, title: title, message: message, opensPost0: opens,
                    closeTitle: closeTitle, close: close ?? done, opened: done)
    }
}

/// The header every screen of the sheet shares: Cancel on the left and the title in the middle.
private struct ShareFrame<Content: View>: View {
    let title: String
    let cancel: () -> Void
    @ViewBuilder let content: Content

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                Text(title).font(.headline)
                HStack {
                    Button("Cancel", action: cancel).frame(minHeight: Post0Design.touchTarget)
                    Spacer()
                }
            }
            .padding(.horizontal, Post0Design.pagePadding)
            // Like a navigation bar, the title row stops growing before Cancel and the title would collide.
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            content
        }
    }
}

private struct ShareEditor: View {
    let model: ShareModel
    let cancel: () -> Void

    var body: some View {
        ShareFrame(title: "Inspiration", cancel: cancel) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    row
                    if model.alreadySaved != nil {
                        Text("Already saved. You can update the note.").font(.footnote).foregroundStyle(.secondary)
                    }
                    TextField("Why did you save it? Optional", text: Binding(get: { model.note }, set: model.setNote),
                              axis: .vertical)
                        .lineLimit(3...6)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .topLeading)
                        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Post0Design.border))
                    if !model.channels.isEmpty {
                        VStack(alignment: .leading, spacing: 12) {
                            Text("Channels").font(.subheadline.weight(.semibold))
                            ChannelTileGrid(channels: model.channels, selected: model.selectedChannelIDs) { channel, isOn in
                                model.setChannel(channel.id, on: isOn)
                            }
                        }
                    }
                    if let failure = model.failure {
                        Text(failure).font(.footnote).foregroundStyle(Post0Design.failure)
                    }
                }
                .padding(Post0Design.pagePadding)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .safeAreaInset(edge: .bottom) {
            Button { Task { await model.save() } } label: {
                Group {
                    if model.stage == .saving { ProgressView().accessibilityLabel("Saving") }
                    else { Text(model.alreadySaved == nil ? "Save" : "Update") }
                }
                .font(.system(size: 16, weight: .semibold))
                .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
            }
            .buttonStyle(Post0PrimaryButtonStyle())
            .disabled(model.stage == .saving)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 8)
            .background(Post0Design.canvas)
        }
    }

    @ViewBuilder private var row: some View {
        let fallback = InspirationWire.title(nil, provider: model.provider)
        switch model.preview {
        case .loaded(let preview):
            InspirationSummaryRow(
                cover: preview.cover, provider: preview.provider ?? model.provider, title: preview.displayTitle,
                subtitle: preview.creatorName
                    ?? (preview.title == nil && preview.cover == nil ? "No title or cover found" : preview.provider?.displayName ?? "")
            )
        case .loading:
            InspirationSummaryRow(cover: nil, provider: model.provider, title: fallback, subtitle: "Loading preview…")
        case .unavailable:
            InspirationSummaryRow(cover: nil, provider: model.provider, title: fallback, subtitle: "No title or cover found")
        }
    }
}

private struct ShareStatus: View {
    @Environment(\.openURL) private var openURL
    @State private var attempt: UUID?
    @State private var problem: String?

    let symbol: String
    let color: Color
    let title: String
    let message: String
    let opensPost0: Bool
    let closeTitle: String
    let close: () -> Void
    let opened: () -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                Image(systemName: symbol).font(.system(size: 44)).foregroundStyle(color).accessibilityHidden(true)
                    .padding(.bottom, 6)
                Text(title).font(.title3.weight(.semibold)).multilineTextAlignment(.center)
                Text(message).font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .padding(Post0Design.pagePadding)
            .padding(.top, 24)
        }
        .safeAreaInset(edge: .bottom) { footer }
        .task(id: attempt) {
            guard let current = attempt else { return }
            do { try await Task.sleep(for: .seconds(5)) } catch { return }
            guard attempt == current else { return }
            attempt = nil
            problem = "Post0 didn’t open. Try again or open it from your Home Screen."
        }
        .onDisappear { attempt = nil }
    }

    private var footer: some View {
        VStack(spacing: 8) {
            if let problem {
                Text(problem).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
            }
            if opensPost0 {
                Button(action: open) {
                    Group {
                        if attempt == nil { Text("Open Post0") } else { ProgressView().accessibilityLabel("Opening Post0") }
                    }
                    .font(.system(size: 16, weight: .semibold))
                    .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                }
                .buttonStyle(Post0PrimaryButtonStyle())
                .disabled(attempt != nil)
                Button(closeTitle, action: close).frame(minHeight: Post0Design.touchTarget)
            } else {
                Button(action: close) {
                    Text(closeTitle)
                        .font(.system(size: 16, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                }
                .buttonStyle(Post0PrimaryButtonStyle())
            }
        }
        .padding(.horizontal, Post0Design.pagePadding)
        .padding(.bottom, 8)
    }

    private func open() {
        problem = nil
        let current = UUID()
        attempt = current
        openURL(InspirationWire.openURL) { accepted in
            guard attempt == current else { return }
            attempt = nil
            if accepted { opened() } else { problem = "Post0 couldn’t open. Try again or open it from your Home Screen." }
        }
    }
}
