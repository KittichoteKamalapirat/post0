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
            ScrollView {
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
                        .post0Field()
                        .accessibilityLabel("Link")
                        .accessibilityIdentifier("saveLinkField")
                    if let message {
                        Text(message)
                            .font(.subheadline)
                            .foregroundStyle(Post0Design.failure)
                            .accessibilityIdentifier("saveLinkMessage")
                    }
                }
                .padding(Post0Design.pagePadding)
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle("Save a link")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) {
                Button(action: save) {
                    Text(isSaving ? "Saving…" : "Save")
                }
                .buttonStyle(Post0PrimaryButtonStyle())
                .disabled(isSaving || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .accessibilityIdentifier("saveLinkSubmit")
                .padding(.horizontal, Post0Design.pagePadding)
                .padding(.vertical, 8)
                .post0PinnedBar(.bottom)
            }
        }
        .foregroundStyle(Post0Design.ink)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(Post0Design.canvas)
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
    @Environment(\.dynamicTypeSize) private var typeSize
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
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done", action: finish)
                        .tint(Post0Design.ink)
                        .accessibilityIdentifier("inspirationDone")
                }
            }
        }
        .foregroundStyle(Post0Design.ink)
        .presentationDragIndicator(.visible)
        .presentationBackground(Post0Design.canvas)
        .onDisappear { Task { await library.flushNote(id) } }
    }

    private func details(_ item: Inspiration) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                summary(item)
                noteField(item)
                if !channels.isEmpty { channelTiles(item) }
                actions(item)
                Button(role: .destructive) {
                    dismiss()
                    Task { await library.remove(id) }
                } label: {
                    Text("Remove")
                        .foregroundStyle(Post0Design.failure)
                        .frame(maxWidth: .infinity, minHeight: Post0Design.touchTarget)
                        .contentShape(Rectangle())
                }
                .accessibilityIdentifier("inspirationRemove")
            }
            .padding(Post0Design.pagePadding)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    private func actions(_ item: Inspiration) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(spacing: 12))
            : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            Button("Open video") { openURL(item.url) }
                .accessibilityIdentifier("inspirationOpenVideo")
            Button(item.isUsed ? "Mark as not used" : "Mark as used") {
                Task { await library.setUsed(id, !item.isUsed) }
            }
            .accessibilityIdentifier("inspirationToggleUsed")
        }
        .buttonStyle(Post0SecondaryButtonStyle())
    }

    private func summary(_ item: Inspiration) -> some View {
        InspirationSummaryRow(cover: item.cover, provider: item.provider, title: item.displayTitle,
                              subtitle: item.creatorName ?? item.provider?.displayName ?? "")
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
    @ScaledMetric(relativeTo: .body) private var minHeight: CGFloat = 112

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
            .frame(minHeight: minHeight)
            .post0Field()
            .overlay(alignment: .topLeading) {
                if text.isEmpty {
                    Text("What do you want to borrow from this video?")
                        .foregroundStyle(Post0Design.muted)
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
