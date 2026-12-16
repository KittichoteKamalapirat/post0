import SwiftUI

@MainActor
struct ScheduledPostSheet: View {
    let row: PublicationRow
    let session: PostizSession
    let fixture: Bool
    let onChanged: @MainActor (PublicationRow?) async -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var original: ScheduledPost?
    @State private var caption = ""
    @State private var date = Date()
    @State private var saving = false
    @State private var confirmCancel = false
    @State private var confirmDiscard = false
    @State private var error: String?
    @FocusState private var editingCaption: Bool

    private var client: ScheduleClient {
        ScheduleClient(configuration: session.configuration, transport: session)
    }

    private var provider: Provider? {
        if case .supported(let provider) = row.channel.platform { return provider }
        return nil
    }

    private var dirty: Bool {
        guard let original else { return false }
        return date != original.date || caption != original.content
    }

    var body: some View {
        NavigationStack {
            Group {
                if let original, let provider {
                    editor(original, provider: provider)
                } else if let error {
                    ContentUnavailableView {
                        Label("Schedule unavailable", systemImage: "calendar.badge.exclamationmark")
                    } description: {
                        Text(error)
                    } actions: {
                        Button("Try again") { Task { await load() } }
                    }
                } else {
                    ProgressView("Loading post")
                }
            }
            .navigationTitle("Scheduled post")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", systemImage: "xmark") {
                        if dirty { confirmDiscard = true } else { dismiss() }
                    }
                    .disabled(saving)
                    .confirmationDialog("Discard changes?", isPresented: $confirmDiscard, titleVisibility: .visible) {
                        Button("Discard changes", role: .destructive) { dismiss() }
                    }
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { editingCaption = false }
                }
            }
        }
        .interactiveDismissDisabled(dirty || saving)
        .task { await load() }
    }

    private func editor(_ post: ScheduledPost, provider: Provider) -> some View {
        let limit = provider.maximumPostTextLength
        let valid = !caption.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && caption.utf16.count <= limit
        return VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    HStack(spacing: 14) {
                        PostThumbnail(row: row)
                        VStack(alignment: .leading, spacing: 8) {
                            ChannelLine(channel: row.channel)
                            Text("Edit this post")
                                .font(.title2.bold()).tracking(-0.6)
                            Text("Only this \(provider.displayName) post will change.")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Caption").font(.headline)
                        TextField("Write a caption", text: $caption, axis: .vertical)
                            .lineLimit(4...10).focused($editingCaption)
                            .accessibilityIdentifier("scheduledCaption")
                        HStack {
                            if provider == .youtube {
                                Text("The video title stays the same.")
                            }
                            Spacer()
                            Text("\(caption.utf16.count)/\(limit)").monospacedDigit()
                                .foregroundStyle(caption.utf16.count > limit ? Post0Design.failure : Color.secondary)
                        }
                        .font(.caption).foregroundStyle(.secondary)
                    }
                    .padding(16)
                    .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
                    .overlay(RoundedRectangle(cornerRadius: Post0Design.cardRadius).strokeBorder(Post0Design.border.opacity(0.75)))
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Publish on").font(.headline)
                        DatePicker("Publish on", selection: $date, in: Date()...)
                            .labelsHidden().accessibilityIdentifier("scheduledTime")
                        Text(TimeZone.current.identifier.replacingOccurrences(of: "_", with: " "))
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
                    Button("Cancel scheduled post", role: .destructive) { confirmCancel = true }
                        .frame(minHeight: 44)
                        .accessibilityIdentifier("cancelScheduledPost")
                        .confirmationDialog("Cancel this \(provider.displayName) post?", isPresented: $confirmCancel,
                                            titleVisibility: .visible) {
                            Button("Cancel scheduled post", role: .destructive) {
                                Task { await submit(.cancel, post: post) }
                            }
                            Button("Keep scheduled", role: .cancel) {}
                        } message: {
                            Text("This removes the post from \(row.channel.name)’s schedule. Other channels stay scheduled.")
                        }
                }
                .frame(maxWidth: 520, alignment: .leading)
                .frame(maxWidth: .infinity)
                .padding(20)
                .disabled(saving)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Post0Design.canvas)
            Divider()
            VStack(spacing: 12) {
                if let error { Text(error).font(.footnote).foregroundStyle(Post0Design.failure) }
                Button {
                    Task { await submit(.save(caption: caption, date: date), post: post) }
                } label: {
                    Text(saving ? "Updating…" : "Save changes").font(.headline)
                        .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                        .background(Post0Design.actionFill, in: Capsule())
                        .foregroundStyle(Post0Design.actionText)
                }
                .disabled(!dirty || !valid || saving)
                .opacity(dirty && valid ? 1 : 0.45)
                .accessibilityIdentifier("saveScheduledPost")
            }
            .frame(maxWidth: 520)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 12)
        }
    }

    private func load() async {
        error = nil
        do {
            let post: ScheduledPost
            if fixture {
                post = ScheduledPost(id: row.id.rawValue, integrationId: row.channel.id.rawValue,
                                     content: row.preview, publishTime: Int64(row.publishTime.timeIntervalSince1970 * 1_000),
                                     version: "fixture")
            } else {
                post = try await client.load(row)
            }
            caption = post.content
            date = post.date
            original = post
        } catch {
            self.error = (error as? ScheduleError ?? .unavailable).localizedDescription
        }
    }

    private func submit(_ change: ScheduledPost.Change, post: ScheduledPost) async {
        guard !saving else { return }
        saving = true
        error = nil
        defer { saving = false }
        do {
            if fixture { _ = try post.changeRequest(change) }
            else { try await client.apply(change, to: post, row: row) }
            switch change {
            case .cancel:
                await onChanged(nil)
            case .save(let caption, let date):
                await onChanged(PublicationRow(id: row.id, channel: row.channel, preview: String(caption.prefix(160)),
                                               publishTime: date, status: .pending(scheduledFor: date), isRecurring: false,
                                               previewURL: row.previewURL, mediaCount: row.mediaCount, hasVideo: row.hasVideo))
            }
            dismiss()
        } catch {
            self.error = (error as? ScheduleError ?? .unavailable).localizedDescription
        }
    }
}
