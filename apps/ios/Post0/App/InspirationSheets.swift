import SwiftUI

/// Paste a link from anywhere, for when the share sheet is not at hand.
struct SaveLinkSheet: View {
    let library: InspirationLibrary
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var message: String?
    @State private var isSaving = false
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                TextField("Instagram, TikTok or YouTube link", text: $text)
                    .keyboardType(.URL)
                    .textContentType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.done)
                    .focused($focused)
                    .onSubmit(save)
                    .padding(.horizontal, 16)
                    .frame(minHeight: Post0Design.actionHeight)
                    .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Post0Design.border))
                    .accessibilityLabel("Link")
                    .accessibilityIdentifier("saveLinkField")
                if let message {
                    Text(message)
                        .font(.subheadline)
                        .foregroundStyle(Post0Design.failure)
                        .padding(.horizontal, 4)
                        .accessibilityIdentifier("saveLinkMessage")
                }
                Spacer(minLength: 0)
            }
            .padding(Post0Design.pagePadding)
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle("Save a link")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) {
                Button(action: save) {
                    Text(isSaving ? "Saving…" : "Save")
                        .font(.system(size: 16, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                }
                .buttonStyle(Post0PrimaryButtonStyle())
                .disabled(isSaving || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .padding(.horizontal, Post0Design.pagePadding)
                .padding(.bottom, 8)
                .accessibilityIdentifier("saveLinkSubmit")
            }
        }
        .foregroundStyle(Post0Design.ink)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .onAppear { focused = true }
    }

    private func save() {
        guard !isSaving else { return }
        guard let url = SharedLink.savableURL(in: text) else {
            message = InspirationWire.unsupportedLinkMessage
            return
        }
        message = nil
        isSaving = true
        Task {
            defer { isSaving = false }
            do {
                try await library.save(url)
                dismiss()
            } catch InspirationError.rejected(let reason) {
                message = reason
            } catch InspirationError.signedOut {
                message = "Sign in to Post0 again to save videos."
            } catch {
                message = "Couldn’t reach Post0. Check your connection and try again."
            }
        }
    }
}

/// One saved video: why it was saved, which channels it is for, and whether it has been used.
struct InspirationDetailSheet: View {
    let library: InspirationLibrary
    let channels: [ChannelSummary]
    let id: String
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var noteNotSaved = false

    private var item: Inspiration? { library.items.first { $0.id == id } }

    var body: some View {
        NavigationStack {
            Group {
                if let item {
                    details(item)
                } else {
                    Color.clear
                }
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle("Saved video")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .destructive) {
                        dismiss()
                        Task { await library.remove(id) }
                    } label: {
                        Text("Remove").foregroundStyle(Post0Design.failure)
                    }
                    .accessibilityIdentifier("inspirationRemove")
                }
            }
        }
        .foregroundStyle(Post0Design.ink)
        .presentationDragIndicator(.visible)
        .onDisappear { Task { await library.flushNote(id) } }
    }

    private func details(_ item: Inspiration) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                summary(item)
                noteField(item)
                if !channels.isEmpty { channelTiles(item) }
                HStack(spacing: 12) {
                    Button { openURL(item.url) } label: {
                        Text("Open video").frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                    }
                    .accessibilityIdentifier("inspirationOpenVideo")
                    Button {
                        Task { await library.setUsed(id, !item.isUsed) }
                    } label: {
                        Text(item.isUsed ? "Mark as not used" : "Mark as used")
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                    }
                    .accessibilityIdentifier("inspirationToggleUsed")
                }
                .font(.system(size: 16, weight: .semibold))
                .buttonStyle(Post0SecondaryButtonStyle())
            }
            .padding(Post0Design.pagePadding)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            Button(action: finish) {
                Text("Done")
                    .font(.system(size: 16, weight: .semibold))
                    .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
            }
            .buttonStyle(Post0PrimaryButtonStyle())
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.bottom, 8)
            .accessibilityIdentifier("inspirationDone")
        }
    }

    private func summary(_ item: Inspiration) -> some View {
        HStack(spacing: 12) {
            InspirationCover(item: item, radius: 10, showsLabel: false).frame(width: 60)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.displayTitle).font(.subheadline.weight(.semibold)).lineLimit(2)
                Text(item.creatorName ?? item.provider?.displayName ?? "")
                    .font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let provider = item.provider { ChannelIcon(asset: provider.badgeAssetName, size: 30) }
        }
        .accessibilityElement(children: .combine)
    }

    private func noteField(_ item: Inspiration) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Why you saved it").font(.subheadline.weight(.semibold))
            InspirationNoteEditor(library: library, id: id, initial: library.unsyncedNotes[id] ?? item.note ?? "") {
                noteNotSaved = false
            }
            if noteNotSaved {
                Text("Couldn’t save your note. It is kept here. Tap Done to try again.")
                    .font(.footnote)
                    .foregroundStyle(Post0Design.failure)
                    .accessibilityIdentifier("inspirationNoteFailure")
            }
        }
    }

    private func channelTiles(_ item: Inspiration) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Channels").font(.subheadline.weight(.semibold))
            ChannelTileGrid(channels: channels, selected: Set(item.channelIDs)) { channel, isOn in
                Task { await library.setChannel(id, channel.id, on: isOn) }
            }
        }
    }

    private func finish() {
        Task {
            if await library.flushNote(id) {
                dismiss()
            } else {
                noteNotSaved = true
            }
        }
    }
}

/// Edits a note in place. The text shown is what the person typed, never the server's copy of it,
/// so a save that lands mid-sentence cannot change what they see.
private struct InspirationNoteEditor: View {
    let library: InspirationLibrary
    let id: String
    let onEdit: () -> Void
    @State private var text: String

    init(library: InspirationLibrary, id: String, initial: String, onEdit: @escaping () -> Void) {
        self.library = library
        self.id = id
        self.onEdit = onEdit
        _text = State(initialValue: initial)
    }

    var body: some View {
        TextEditor(text: $text)
            .scrollContentBackground(.hidden)
            .padding(8)
            .frame(minHeight: 112)
            .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Post0Design.border))
            .overlay(alignment: .topLeading) {
                if text.isEmpty {
                    Text("What do you want to borrow from this video?")
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 13)
                        .padding(.vertical, 16)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .accessibilityLabel("Why you saved it")
            .accessibilityIdentifier("inspirationNote")
            .onChange(of: text) { _, typed in
                if typed.count > InspirationWire.maximumNoteLength {
                    text = String(typed.prefix(InspirationWire.maximumNoteLength))
                    return
                }
                onEdit()
                library.typeNote(id, typed)
            }
    }
}
