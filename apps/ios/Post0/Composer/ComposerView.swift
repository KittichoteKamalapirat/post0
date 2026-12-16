import PhotosUI
import SwiftUI

@MainActor
struct ComposerView: View {
    @ObservedObject var model: ComposerViewModel
    let onVideoSelected: ComposerViewModel.VideoImportAction
    let onPhotosSelected: ComposerViewModel.PhotoImportAction
    let onDiscardMedia: @MainActor (LocalVideo) async -> Void
    let onStartNewPost: @MainActor () async -> Void
    let onAddChannel: @MainActor () -> Void
    let onReview: @MainActor () -> Void
    var onSchedule: (@MainActor () -> Void)? = nil
    var onSaveDraft: (@MainActor () -> Void)? = nil
    var isOnboarding = false
    var groups: [ChannelGroup] = []
    var onRetry: ((AccountID) -> Void)? = nil

    @State private var editingCover = false
    private enum Replacement { case video, photos }
    @State private var replacement: Replacement?
    @State private var replacing = false
    @State private var pickVideo = false
    @State private var pickPhotos = false
    @State private var pickerItem: PhotosPickerItem?
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var reviewingChannels = false
    @State private var confirmDiscard = false
    @Environment(\.dismiss) private var dismiss
    @State private var expandedProvider: Provider?
    @FocusState private var writingCaption: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if isOnboarding { introduction }
                    mediaSection
                    if let state = model.publishState, model.hasSubmitted {
                        publicationStatus(state)
                    }
                    textSection
                    accountsSection
                    if model.form.hasSelectedAccount(for: .tiktok, accounts: model.accounts) {
                        options(.tiktok, summary: model.form.tiktokInbox == true ? "Inbox" : model.form.tiktokPrivacy?.composerLabel ?? "Choose audience") { tiktokSection }
                    }
                    if model.form.hasSelectedAccount(for: .youtube, accounts: model.accounts) {
                        options(.youtube, summary: model.form.youtubeVisibility.composerLabel) { youtubeSection }
                    }
                    if model.form.hasSelectedAccount(for: .pinterest, accounts: model.accounts) {
                        pinterestSection
                    }
                    if let error = model.errorMessage {
                        Label(error, systemImage: "exclamationmark.triangle.fill")
                            .font(.subheadline)
                            .foregroundStyle(Post0Design.failure)
                            .accessibilityIdentifier("composerError")
                    } else if let validation = model.validationMessage, model.video != nil {
                        Label(validation, systemImage: "info.circle")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .accessibilityIdentifier("composerValidation")
                    }
                }
                .padding(.horizontal, Post0Design.pagePadding)
                .padding(.top, isOnboarding ? 20 : 10)
                .padding(.bottom, 24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: expandedProvider) { _, provider in
                guard let provider else { return }
                withAnimation(reduceMotion ? nil : .snappy) {
                    proxy.scrollTo(provider, anchor: .top)
                }
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            if isOnboarding {
                FirstPostProgress(step: 2)
                    .padding(.trailing, 46)
                    .padding(.horizontal, Post0Design.pagePadding)
                    .frame(maxWidth: 640, minHeight: 52)
                    .frame(maxWidth: .infinity)
                    .background(Post0Design.canvas)
            }
        }
        .background(Post0Design.canvas)
        .foregroundStyle(Post0Design.ink)
        .tint(Post0Design.ink)
        .navigationBarBackButtonHidden(!isOnboarding && (model.hasUnsavedChanges || model.isImportingMedia))
        .alert("Discard unsaved changes?", isPresented: $confirmDiscard) {
            if let onSaveDraft, model.canSaveDraft {
                Button("Save draft", action: onSaveDraft)
            }
            Button("Discard changes", role: .destructive) { dismiss() }
            Button("Keep editing", role: .cancel) {}
        }
        .toolbar {
            if !isOnboarding && model.hasUnsavedChanges {
                ToolbarItem(placement: .topBarLeading) {
                    Button { confirmDiscard = true } label: {
                        Image(systemName: "chevron.left")
                    }
                    .disabled(model.isImportingMedia)
                    .accessibilityLabel("Back")
                    .accessibilityIdentifier("composerBackButton")
                }
            }
            if let onSaveDraft, !model.hasSubmitted {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Save draft", action: onSaveDraft)
                        .disabled(!model.canSaveDraft)
                        .accessibilityIdentifier("saveDraftButton")
                }
            }
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { writingCaption = false }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !writingCaption { publishAction }
        }
        .navigationTitle(isOnboarding ? "" : "New post")
        .task(id: model.directIDs) { await model.refreshCreators() }
        .task(id: ObjectIdentifier(model)) { await model.refreshChannelOrder() }
        .onChange(of: pickerItem) { _, newItem in
            guard let newItem else { return }
            Task {
                await model.importMedia { try await onVideoSelected(newItem) }
                pickerItem = nil
            }
        }
        .onChange(of: photoItems) { _, items in
            guard !items.isEmpty else { return }
            Task {
                await model.importMedia { try await onPhotosSelected(items) }
                photoItems = []
            }
        }
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 9) {
            Text("Create your first post")
                .font(.largeTitle.bold())
                .tracking(-1)
                .padding(.top, 4)
        }
    }

    private var mediaSection: some View {
        return VStack(alignment: .leading, spacing: 10) {
            if let media = model.video {
                MediaPreview(media: media, coverMilliseconds: model.form.coverMilliseconds)
                if media.isPhoto && model.canEditMedia {
                    Text("\(media.fileURLs.count) of \(LocalMedia.maxPhotos) photos")
                        .font(.subheadline.weight(.medium))
                        .accessibilityIdentifier("photoCount")
                    carousel(media)
                } else if !media.isPhoto {
                    HStack(spacing: 10) {
                        Text(media.fileURL.lastPathComponent)
                            .font(.subheadline.weight(.medium))
                            .lineLimit(1)
                            .truncationMode(.middle)
                            .accessibilityIdentifier("selectedVideoName")
                        Spacer(minLength: 0)
                        Text("\(media.pixelWidth)×\(media.pixelHeight)")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        if model.canEditMedia {
                            Button {
                                Task { await model.removeMedia(media.fileURL, discard: onDiscardMedia) }
                            } label: {
                                Image(systemName: "trash")
                                    .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                            }
                            .accessibilityLabel("Remove video")
                        }
                    }
                    .padding(.leading, 4)
                }
            } else {
                Text("Add media")
                    .font(.title2.bold())
                    .tracking(-0.5)
            }
            if model.isImportingMedia {
                ProgressView("Preparing media on this iPhone…")
                    .accessibilityIdentifier("videoImportProgress")
            } else if model.canEditMedia {
                mediaControls
                if let message = model.mediaError {
                    Label(message, systemImage: "exclamationmark.triangle.fill")
                        .font(.subheadline)
                        .foregroundStyle(Post0Design.failure)
                        .accessibilityIdentifier("mediaImportError")
                }
            }
        }
    }

    private var mediaControls: some View {
        let empty = model.video == nil
        return VStack(spacing: 8) {
            HStack(spacing: 10) {
                if empty {
                    Button { pickVideo = true } label: { pickerLabel("Video", symbol: "video", prominent: true) }
                        .accessibilityIdentifier("chooseVideoButton")
                    Button { pickPhotos = true } label: { pickerLabel("Photos", symbol: "photo.on.rectangle", prominent: true) }
                        .accessibilityIdentifier("choosePhotosButton")
                } else {
                    if model.video?.isPhoto == false {
                        Button { writingCaption = false; editingCover = true } label: {
                            pickerLabel("Edit cover", symbol: "rectangle.stack", prominent: false)
                        }
                        .accessibilityIdentifier("editCover")
                    }
                    Button { writingCaption = false; replacing = true } label: {
                        pickerLabel("Replace media", symbol: "arrow.triangle.2.circlepath", prominent: false)
                    }
                    .accessibilityIdentifier("replaceMedia")
                }
            }
            .buttonStyle(.plain)
            if let time = model.form.coverMilliseconds {
                Text("Cover at \(Double(time) / 1000, specifier: "%.2f") s · TikTok Direct Post and Instagram Reels. Drafts with a cover stay on this iPhone.")
                    .font(.footnote).foregroundStyle(Post0Design.muted)
            }
        }
        .photosPicker(isPresented: $pickVideo, selection: $pickerItem, matching: .videos)
        .photosPicker(isPresented: $pickPhotos, selection: $photoItems, maxSelectionCount: LocalMedia.maxPhotos,
                      selectionBehavior: .ordered, matching: .images)
        .sheet(isPresented: $replacing, onDismiss: {
            switch replacement {
            case .video: pickVideo = true
            case .photos: pickPhotos = true
            case nil: break
            }
            replacement = nil
        }) {
            NavigationStack {
                List {
                    Section {
                        Button { replacement = .video; replacing = false } label: {
                            Label("Choose video", systemImage: "video").frame(minHeight: 44)
                        }
                        Button { replacement = .photos; replacing = false } label: {
                            Label("Choose photos", systemImage: "photo.on.rectangle").frame(minHeight: 44)
                        }
                    } footer: {
                        Text(model.form.hasSelectedAccount(for: .youtube, accounts: model.accounts)
                             ? "Your selection replaces the current media. Choosing photos also removes YouTube from this post."
                             : "Your selection replaces the current media. Your caption stays.")
                    }
                }
                .navigationTitle("Replace media")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { replacing = false }.accessibilityIdentifier("cancelReplacement")
                    }
                }
            }
            .tint(Post0Design.ink)
            .presentationDetents([.height(330), .large])
        }
        .sheet(isPresented: $editingCover) {
            if let video = model.video, !video.isPhoto {
                CoverEditor(video: video, initial: model.form.coverMilliseconds) { value in
                    if model.video == video, model.canEditMedia { model.form.coverMilliseconds = value }
                }
            }
        }
    }

    @ViewBuilder
    private func pickerLabel(_ title: String, symbol: String, prominent: Bool) -> some View {
        if prominent {
            VStack(spacing: 8) {
                Image(systemName: symbol)
                    .font(.title3.weight(.semibold))
                    .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                    .foregroundStyle(Post0Design.ink)
                    .background(Post0Design.quietFill, in: Circle())
                Text(title).font(.headline)
            }
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity)
            .editorCard()
            .contentShape(Rectangle())
        } else {
            Label(title, systemImage: symbol)
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity, minHeight: 44)
                .overlay(Capsule().strokeBorder(Post0Design.border))
                .contentShape(Rectangle())
        }
    }

    private func carousel(_ media: LocalMedia) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 9) {
                ForEach(Array(media.fileURLs.enumerated()), id: \.element) { index, url in
                    Menu {
                        if index > 0 {
                            Button("Make cover", systemImage: "photo") { model.movePhoto(url, to: 0) }
                        }
                        if index > 1 {
                            Button("Move left", systemImage: "arrow.left") { model.movePhoto(url, to: index - 1) }
                        }
                        if index < media.photoCount - 1 {
                            Button("Move right", systemImage: "arrow.right") { model.movePhoto(url, to: index + 1) }
                        }
                        Button("Remove photo", systemImage: "trash", role: .destructive) {
                            Task { await model.removeMedia(url, discard: onDiscardMedia) }
                        }
                    } label: {
                        LocalPhotoPreview(url: url, thumbnail: true)
                            .frame(width: 72, height: 72)
                            .overlay(alignment: .bottom) {
                                HStack(spacing: 4) {
                                    Text(index == 0 ? "Cover" : String(index + 1))
                                    Spacer(minLength: 0)
                                    Image(systemName: "ellipsis")
                                }
                                .foregroundStyle(.white)
                                .font(.caption2.bold())
                                .padding(7)
                                .background(LinearGradient(colors: [.clear, .black.opacity(0.8)], startPoint: .top, endPoint: .bottom))
                            }
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Photo \(index + 1) of \(media.photoCount)")
                    .accessibilityHint("Change the order or remove this photo")
                    .accessibilityIdentifier("photoMenu.\(index)")
                }
            }
        }
        .scrollIndicators(.hidden)
        .animation(reduceMotion ? nil : .snappy, value: media.fileURLs)
    }

    private var textSection: some View {
        let limiting = model.accounts.filter(model.form.isSelected).map(\.provider)
            .min { $0.maximumPostTextLength < $1.maximumPostTextLength }
        let maximum = limiting?.maximumPostTextLength
        let length = limiting?.captionLength(model.form.text) ?? 0
        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text("Caption").font(.subheadline.bold())
                Spacer()
                if let maximum {
                    Text(limiting == .threads ? "\(length) / \(maximum) bytes" : "\(length) / \(maximum)")
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(length > maximum ? Post0Design.failure : Color.secondary)
                }
            }
            .padding(.horizontal, 5)
            TextEditor(text: formBinding(\.text))
                .foregroundColor(Post0Design.ink)
                .tint(Post0Design.ink)
                .focused($writingCaption)
                .disabled(model.hasSubmitted)
                .scrollContentBackground(.hidden)
                .frame(height: writingCaption || typeSize.isAccessibilitySize ? 160 : 74)
                .overlay(alignment: .topLeading) {
                    if model.form.text.isEmpty {
                        Text("Write a caption…")
                            .foregroundStyle(.secondary)
                            .padding(.top, 8)
                            .padding(.leading, 5)
                            .allowsHitTesting(false)
                            .accessibilityHidden(true)
                    }
                }
                .accessibilityLabel("Post text")
                .accessibilityHint("Shared across all selected channels.")
                .accessibilityIdentifier("postTextField")
            if model.video == nil && !model.form.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Text("Save text as a draft or finish it on the web. Add media to publish here.")
                    .font(.footnote).foregroundStyle(.secondary)
                    .padding(.horizontal, 5)
            }
            if model.form.hasSelectedAccount(for: .youtube, accounts: model.accounts) {
                Text("YouTube uses your first line unless you set a title below.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 5)
            }
        }
        .padding(12)
        .editorCard()
    }

    private var accountsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Publish to").font(.title3.bold())
                Spacer()
                Button(action: onAddChannel) {
                    Label("Add channel", systemImage: "plus")
                        .font(.subheadline.weight(.semibold))
                        .frame(minHeight: 44)
                }
                .accessibilityIdentifier("addChannelButton")
            }
            if model.accounts.isEmpty {
                Text("Add a channel to choose where to publish.")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("noConnectedAccountsMessage")
            } else {
                if !groups.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            ForEach(groups) { group in
                                let members = group.members(in: model.accounts).filter { $0.availability == .ready }
                                let selected = !members.isEmpty && members.allSatisfy(model.form.isSelected)
                                Button { model.toggleGroup(group) } label: {
                                    Text("\(group.name) · \(members.count)")
                                        .padding(.horizontal, 14).frame(minHeight: 44)
                                        .foregroundStyle(selected ? Color.white : Post0Design.ink)
                                        .background(selected ? Post0Design.ink : Post0Design.quietFill, in: Capsule())
                                }
                                .disabled(members.isEmpty)
                                .accessibilityAddTraits(selected ? .isSelected : [])
                            }
                            if !model.form.selectedAccountIDs.isEmpty {
                                Button("Clear all") {
                                    for account in model.accounts where model.form.isSelected(account) {
                                        model.select(account, selected: false)
                                    }
                                }
                            }
                        }
                    }
                }
                PublishChannelGrid(model: model)
                    .padding(.vertical, 4)
                if let notice = model.selectionNotice {
                    Text(notice).font(.footnote).foregroundStyle(Post0Design.ink)
                        .onAppear { AccessibilityNotification.Announcement(notice).post() }
                } else if Set(model.accounts.map(\.provider)).count < model.accounts.count {
                    Text("Choose up to 10 accounts. Accounts on the same platform share settings.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                ForEach(model.displayAccounts) { account in
                    if account.availability != .ready {
                        Text("\(account.displayName) · \(account.provider.displayName) — \(availabilityText(account.availability))")
                            .font(.footnote).foregroundStyle(Post0Design.attention)
                    }
                }
                ForEach(Provider.allCases, id: \.self) { provider in
                    if model.accounts.contains(where: { $0.provider == provider && $0.availability == .ready }),
                       let media = model.video, let issue = ComposerFormState.mediaIssue(media, for: provider) {
                        Text(issue == .photoOnYouTube ? "YouTube requires a video." : issue.message)
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
                let selected = model.displayAccounts.filter { model.form.isSelected($0) }
                if !selected.isEmpty {
                    Button { reviewingChannels = true } label: {
                        HStack {
                            Text("\(selected.count) selected · " + selected.map(\.channelLabel).joined(separator: ", "))
                                .font(.subheadline.weight(.semibold)).lineLimit(1)
                            Spacer()
                            Image(systemName: "chevron.right").font(.footnote).foregroundStyle(.secondary)
                        }
                        .frame(minHeight: Post0Design.touchTarget)
                        .contentShape(Rectangle())
                    }
                    .accessibilityIdentifier("reviewSelectedChannels")
                }
            }
        }
        .disabled(model.hasSubmitted)
        .sheet(isPresented: $reviewingChannels) {
            NavigationStack {
                List(model.displayAccounts.filter { model.form.isSelected($0) }) { account in
                    HStack(spacing: 12) {
                        ChannelAvatar(account: account, selected: false)
                        VStack(alignment: .leading) {
                            Text(account.displayName).font(.headline)
                            Text(account.provider.displayName).font(.subheadline).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button {
                            model.select(account, selected: false)
                            if model.form.selectedAccountIDs.isEmpty { reviewingChannels = false }
                        } label: {
                            Image(systemName: "xmark").frame(width: 44, height: 44)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Remove \(account.displayName) on \(account.provider.displayName)")
                    }
                }
                .navigationTitle("Selected channels")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { reviewingChannels = false }
                    }
                }
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
    }

    private func accountImage(_ account: ConnectedAccount) -> some View {
        let asset = account.provider.badgeAssetName
        return AsyncImage(url: account.profileImageURL) { phase in
            if case .success(let image) = phase {
                image.resizable().scaledToFill().clipShape(Circle())
                    .overlay(alignment: .bottomTrailing) {
                        ChannelIcon(asset: asset, size: 16).background(.white, in: Circle())
                    }
            } else {
                ChannelIcon(asset: asset, size: 36)
            }
        }
        .frame(width: 36, height: 36)
        .accessibilityHidden(true)
    }

    private func options<Details: View>(_ provider: Provider, summary: String, @ViewBuilder details: () -> Details) -> some View {
        let expanded = expandedProvider == provider
        return VStack(spacing: 14) {
            Button {
                withAnimation(reduceMotion ? nil : .snappy) {
                    expandedProvider = expanded ? nil : provider
                }
            } label: {
                HStack(spacing: 10) {
                    ChannelIcon(asset: provider.badgeAssetName, size: 24)
                    Text("\(provider.displayName) options").font(.subheadline.bold())
                    Spacer(minLength: 4)
                    Text(summary).font(.footnote).foregroundStyle(.secondary)
                    Image(systemName: expanded ? "chevron.up" : "chevron.down")
                        .font(.footnote.weight(.semibold))
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("\(provider.rawValue)OptionsButton")
            .accessibilityValue(expanded ? "Expanded" : "Collapsed")
            if expanded {
                Divider()
                details().padding(.bottom, 10)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 8)
        .editorCard()
        .id(provider)
        .disabled(model.hasSubmitted)
    }

    private var tiktokSection: some View {
        VStack(spacing: 14) {
            Toggle("Send to TikTok Inbox", isOn: Binding(
                get: { model.form.tiktokInbox == true },
                set: { model.form.tiktokInbox = $0 ? true : nil }
            ))
            if model.form.tiktokInbox == true {
                Text("Open the notification in your TikTok inbox to edit and publish. Add your caption in TikTok.")
                    .font(.footnote)
            } else {
                directTikTokSettings
            }
        }
    }

    private var directTikTokSettings: some View {
        VStack(spacing: 14) {
            ForEach(model.tikTokAccounts) { account in
                Text(model.creators[account.id]?.nickname ?? account.displayName)
                    .font(.subheadline.weight(.medium))
            }
            if model.creatorLoadFailed {
                Button("Retry TikTok permissions") { Task { await model.refreshCreators() } }
            }
            LabeledContent("Who can view") {
                Picker("Who can view", selection: tiktokPrivacyBinding) {
                    Text("Choose audience").tag("")
                    ForEach(model.audiences, id: \.rawValue) { privacy in
                        Text(privacy.composerLabel).tag(privacy.rawValue)
                            .disabled(model.form.tiktokBrandedContent && privacy == .selfOnly)
                    }
                }
                .labelsHidden()
                .accessibilityIdentifier("tiktokPrivacyPicker")
            }
            if !model.audiences.isEmpty && !model.audiences.contains(.publicToEveryone) {
                Text("TikTok hasn’t made Everyone available for this selection. Check the privacy settings of your selected TikTok accounts.")
                    .font(.footnote).foregroundStyle(Post0Design.muted)
            }
            Toggle("Allow comments", isOn: formBinding(\.tiktokAllowComments))
                .disabled(!model.commentsAvailable)
                .accessibilityIdentifier("tiktokAllowCommentsToggle")
            if model.video?.isPhoto != true {
                Toggle("Allow Duet", isOn: formBinding(\.tiktokAllowDuet))
                    .disabled(!model.duetAvailable)
                    .accessibilityIdentifier("tiktokAllowDuetToggle")
                Toggle("Allow Stitch", isOn: formBinding(\.tiktokAllowStitch))
                    .disabled(!model.stitchAvailable)
                    .accessibilityIdentifier("tiktokAllowStitchToggle")
            }
            Toggle("Disclose commercial content", isOn: commercialDisclosureBinding)
                .accessibilityIdentifier("tiktokCommercialDisclosureToggle")
            if model.form.tiktokDiscloseCommercialContent {
                Toggle("Your brand", isOn: formBinding(\.tiktokYourBrand))
                    .accessibilityIdentifier("tiktokYourBrandToggle")
                Toggle("Branded content", isOn: formBinding(\.tiktokBrandedContent))
                    .disabled(model.form.tiktokPrivacy == .selfOnly)
                    .accessibilityIdentifier("tiktokBrandedContentToggle")
                if model.form.tiktokPrivacy == .selfOnly || model.form.tiktokBrandedContent {
                    Text("Branded content cannot be private.").font(.footnote)
                }
                if model.form.tiktokBrandedContent {
                    Text("TikTok will label this post “Paid partnership”.").font(.footnote)
                } else if model.form.tiktokYourBrand {
                    Text("TikTok will label this post “Promotional content”.").font(.footnote)
                }
            }
            if model.video?.isPhoto != true {
                Toggle("AI-generated content", isOn: formBinding(\.tiktokAIGenerated))
                    .accessibilityIdentifier("tiktokAIGeneratedToggle")
            } else {
                Toggle("Automatically add music", isOn: Binding(
                    get: { model.form.tiktokAutoMusic == true },
                    set: { model.form.tiktokAutoMusic = $0 ? true : nil }
                ))
            }
        }
    }

    private var pinterestSection: some View {
        options(.pinterest, summary: "Pin settings") {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(model.accounts.filter { $0.provider == .pinterest && model.form.isSelected($0) }) { account in
                    PinBoardPicker(account: account, client: model.creatorClient, selection: Binding(
                        get: { model.form.pinterestBoards?[account.id.rawValue] ?? "" },
                        set: { id in
                            var boards = model.form.pinterestBoards ?? [:]
                            boards[account.id.rawValue] = id.isEmpty ? nil : id
                            model.form.pinterestBoards = boards
                        }
                    ))
                }
                TextField("Pin title (optional)", text: Binding(
                    get: { model.form.pinTitle ?? "" },
                    set: { model.form.pinTitle = $0.isEmpty ? nil : $0 }
                ))
                TextField("Website link (optional)", text: Binding(
                    get: { model.form.pinLink ?? "" },
                    set: { model.form.pinLink = $0.isEmpty ? nil : $0 }
                )).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                if model.video?.isPhoto == false {
                    Text("Pinterest uses the first frame as the video cover.").font(.caption)
                }
            }
        }
    }

    private var youtubeSection: some View {
        VStack(spacing: 14) {
            LabeledContent("Visibility") {
                Picker("Visibility", selection: youtubeVisibilityBinding) {
                    ForEach([YouTubeVisibility.public, .unlisted, .private], id: \.rawValue) { visibility in
                        Text(visibility.composerLabel).tag(visibility.rawValue)
                    }
                }
                .labelsHidden()
                .accessibilityIdentifier("youtubeVisibilityPicker")
            }
            Toggle("Made for kids", isOn: formBinding(\.youtubeMadeForKids))
                .accessibilityIdentifier("youtubeMadeForKidsToggle")
            TextField("YouTube title (optional)", text: Binding(
                get: { model.form.customYouTubeTitle ?? "" },
                set: { model.form.customYouTubeTitle = $0.isEmpty ? nil : $0 }
            ))
            .textFieldStyle(.roundedBorder)
            .accessibilityIdentifier("youtubeTitle")
            Text(model.selectedYouTubeTitle ?? "Add a title of 2 to 100 characters")
                .font(.footnote).foregroundStyle(.secondary)
                .accessibilityIdentifier("youtubeDerivedTitle")
        }
    }

    private var publishAction: some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            if model.hasSubmitted && !model.isPublishing {
                Button {
                    Task { await onStartNewPost() }
                } label: {
                    Text("Start a new post")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                        .foregroundStyle(.white)
                        .background(Post0Design.ink, in: Capsule())
                }
                .accessibilityIdentifier("startNewPostButton")
            } else {
                if let onSchedule {
                    Button(action: onSchedule) {
                        Label("Schedule", systemImage: "calendar")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                            .overlay(Capsule().strokeBorder(Post0Design.border))
                            .contentShape(Capsule())
                    }
                    .disabled(!model.canEditMedia)
                    .accessibilityLabel("Schedule for later")
                    .accessibilityIdentifier(isOnboarding ? "onboardingScheduleButton" : "schedulePostButton")
                }
                Button(action: onReview) {
                    Text("Review post")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                        .foregroundStyle(model.canPublish ? Color.white : Post0Design.ink.opacity(0.65))
                        .background(model.canPublish ? Post0Design.ink : Post0Design.ink.opacity(0.08), in: Capsule())
                }
                .disabled(!model.canPublish)
                .accessibilityIdentifier(isOnboarding ? "onboardingReviewButton" : "publishNowButton")
            }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, Post0Design.pagePadding)
        .padding(.vertical, 12)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .background(Post0Design.card)
        .overlay(alignment: .top) { Divider() }
    }

    private func publicationStatus(_ state: PublishState) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            uploadProgress(state.upload)
                .font(.headline)
            ForEach(model.displayAccounts) { account in
                if let result = state.destinations[account.id] {
                    Divider()
                    HStack(alignment: .top, spacing: 12) {
                        accountImage(account)
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(account.provider.displayName) · \(account.displayName)")
                                .font(.subheadline.bold())
                            Text(destinationStatus(result)).font(.subheadline)
                            if let guidance = recoveryGuidance(result) {
                                Text(guidance).font(.footnote).foregroundStyle(.secondary)
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("destinationResult.\(account.id.rawValue)")
                        if state.retryableAccounts.contains(account.id), let onRetry {
                            Spacer(minLength: 0)
                            Button("Retry") { onRetry(account.id) }
                                .font(.subheadline.bold())
                                .frame(minHeight: 44)
                                .disabled(model.isPublishing)
                                .accessibilityLabel("Retry \(account.provider.displayName)")
                                .accessibilityIdentifier("retryDestination.\(account.id.rawValue)")
                        }
                    }
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .editorCard()
    }

    @ViewBuilder
    private func uploadProgress(_ state: UploadState) -> some View {
        switch state {
        case .pending:
            Text("Waiting to upload")
        case .uploading(let progress):
            ProgressView("Uploading media", value: progress, total: 1)
                .accessibilityValue("\(Int((progress * 100).rounded())) percent")
                .accessibilityIdentifier("composerUploadProgress")
        case .uploaded:
            Label("Media uploaded", systemImage: "checkmark.circle.fill")
        case .failed:
            Label("Media upload failed", systemImage: "xmark.circle.fill")
        case .cancelled:
            Text("Upload cancelled")
        }
    }

    private func formBinding<Value>(_ keyPath: WritableKeyPath<ComposerFormState, Value>) -> Binding<Value> {
        Binding(
            get: { model.form[keyPath: keyPath] },
            set: { value in
                var form = model.form
                form[keyPath: keyPath] = value
                model.form = form
            }
        )
    }

    private var tiktokPrivacyBinding: Binding<String> {
        Binding(
            get: { model.form.tiktokPrivacy?.rawValue ?? "" },
            set: { value in
                let privacy = TikTokPrivacy(rawValue: value)
                var form = model.form
                form.tiktokPrivacy = privacy
                model.form = form
            }
        )
    }

    private var youtubeVisibilityBinding: Binding<String> {
        Binding(
            get: { model.form.youtubeVisibility.rawValue },
            set: { value in
                guard let visibility = YouTubeVisibility(rawValue: value) else { return }
                var form = model.form
                form.youtubeVisibility = visibility
                model.form = form
            }
        )
    }

    private var commercialDisclosureBinding: Binding<Bool> {
        Binding(
            get: { model.form.tiktokDiscloseCommercialContent },
            set: { disclosed in
                var form = model.form
                form.tiktokDiscloseCommercialContent = disclosed
                if !disclosed {
                    form.tiktokYourBrand = false
                    form.tiktokBrandedContent = false
                }
                model.form = form
            }
        )
    }

    private func availabilityText(_ availability: AccountAvailability) -> String {
        switch availability {
        case .ready:
            "Connected"
        case .reconnectRequired:
            "Reconnect required"
        case .unavailable(let reason):
            reason
        }
    }

    private func destinationStatus(_ state: DestinationState) -> String {
        switch state {
        case .pending: "Waiting"
        case .submitting: "Sending to platform"
        case .accepted: "Accepted by Post0"
        case .processing: "Processing on platform"
        case .published: "Published"
        case .failed(_, let reason, _): "Failed. \(reason)"
        case .outcomeUnknown: "Publication status is not confirmed"
        case .cancelled: "Cancelled"
        }
    }

    private func recoveryGuidance(_ state: DestinationState) -> String? {
        switch state {
        case .failed(_, _, let recovery):
            switch recovery {
            case .signIn: "Sign in again, then retry."
            case .reconnect: "Reconnect this account before retrying."
            case .editDraft: "Review the post settings, then try again."
            case .retrySafe: "It is safe to retry this destination."
            case .inspectStatus: "Check status before retrying to avoid a duplicate post."
            }
        case .outcomeUnknown:
            "Check status before retrying to avoid a duplicate post."
        default:
            nil
        }
    }
}

extension Provider {
    var badgeAssetName: String {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube, .facebook, .threads, .linkedin, .x, .pinterest: "Source\(displayName)"
        }
    }
}

private extension View {
    func editorCard() -> some View {
        let shape = RoundedRectangle(cornerRadius: 20, style: .continuous)
        return background(Post0Design.card, in: shape)
            .overlay(shape.strokeBorder(Post0Design.border.opacity(0.62)).allowsHitTesting(false))
    }
}

struct ChannelRows<Row: View>: View {
    @ObservedObject var model: ComposerViewModel
    @ViewBuilder let row: (ConnectedAccount) -> Row
    @State private var target: AccountID?

    var body: some View {
        let accounts = model.displayAccounts
        ForEach(Array(accounts.enumerated()), id: \.element.id) { index, account in
            if index > 0 { Divider().padding(.leading, 48) }
            HStack(spacing: 4) {
                row(account)
                if accounts.count > 1 {
                    Image(systemName: "line.3.horizontal")
                        .foregroundStyle(.secondary)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                        .draggable(account.id.rawValue) {
                            Label(account.displayName, systemImage: "line.3.horizontal")
                                .padding().background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12))
                        }
                        .accessibilityLabel("Reorder \(account.displayName)")
                        .accessibilityIdentifier("reorderChannel.\(index)")
                        .accessibilityAdjustableAction { direction in
                            let next = index + (direction == .increment ? 1 : -1)
                            if accounts.indices.contains(next) {
                                model.moveChannel(account.id, to: accounts[next].id)
                            }
                        }
                }
            }
            .background(target == account.id ? Post0Design.quietFill : Color.clear)
            .contentShape(Rectangle())
            .dropDestination(for: String.self) { items, _ in
                guard let source = accounts.first(where: { $0.id.rawValue == items.first }),
                      source.id != account.id else { return false }
                withAnimation { model.moveChannel(source.id, to: account.id) }
                return true
            } isTargeted: { active in
                if active { target = account.id }
                else if target == account.id { target = nil }
            }
        }
    }
}

private extension ConnectedAccount {
    var channelLabel: String {
        displayName.split(whereSeparator: \.isWhitespace).first.map(String.init) ?? provider.displayName
    }
}

private struct ChannelAvatar: View {
    let account: ConnectedAccount
    let selected: Bool

    var body: some View {
        AsyncImage(url: account.profileImageURL) { phase in
            if case .success(let image) = phase {
                image.resizable().scaledToFill()
            } else {
                ZStack {
                    Circle().fill(Post0Design.quietFill)
                    Text(String(account.channelLabel.prefix(1))).font(.headline)
                }
            }
        }
        .frame(width: 50, height: 50)
        .clipShape(Circle())
        .overlay {
            if selected { Circle().stroke(Post0Design.ink, lineWidth: 2).padding(-3) }
        }
        .overlay(alignment: .bottomTrailing) {
            ChannelIcon(asset: account.provider.badgeAssetName, size: 19)
                .padding(1.5)
                .background(.white, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                .offset(x: 2, y: 2)
        }
        .accessibilityHidden(true)
    }
}

struct ChannelInsertion: Equatable {
    let slot: Int
    let point: CGPoint

    static func nearest(to location: CGPoint, frames: [CGRect], rtl: Bool) -> ChannelInsertion? {
        // Pick the row first so the empty end of a wrapped row stays a valid drop target.
        let visible = frames.indices.filter { !frames[$0].isEmpty }
        guard let nearest = visible.min(by: { abs(frames[$0].midY - location.y) < abs(frames[$1].midY - location.y) })
        else { return nil }
        let row = visible.filter { frames[$0].minY == frames[nearest].minY }
        guard let index = row.min(by: { abs(frames[$0].midX - location.x) < abs(frames[$1].midX - location.x) })
        else { return nil }
        let frame = frames[index]
        let right = location.x >= frame.midX
        return ChannelInsertion(slot: index + (right != rtl ? 1 : 0),
                                point: CGPoint(x: right ? frame.maxX + 2 : frame.minX - 2, y: frame.midY))
    }

    func destination(from source: Int) -> Int {
        slot > source ? slot - 1 : slot
    }
}

private struct ChannelDrop: DropDelegate {
    static let type = "ai.post0.channel-position"
    let frames: [CGRect]
    let rtl: Bool
    @Binding var insertion: ChannelInsertion?
    let move: (ChannelInsertion) -> Void

    func dropUpdated(info: DropInfo) -> DropProposal? {
        insertion = ChannelInsertion.nearest(to: info.location, frames: frames, rtl: rtl)
        return DropProposal(operation: .move)
    }

    func dropExited(info: DropInfo) { insertion = nil }

    func performDrop(info: DropInfo) -> Bool {
        defer { insertion = nil }
        guard let position = ChannelInsertion.nearest(to: info.location, frames: frames, rtl: rtl) else { return false }
        move(position)
        return true
    }
}

private struct PublishChannelGrid: View {
    @ObservedObject var model: ComposerViewModel
    @Environment(\.layoutDirection) private var direction
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .caption) private var cellWidth: CGFloat = 62
    @State private var source: AccountID?
    @State private var frames: [AccountID: CGRect] = [:]
    @State private var insertion: ChannelInsertion?
    @Namespace private var gridSpace

    var body: some View {
        let accounts = model.displayAccounts
        let rects = accounts.map { frames[$0.id] ?? .zero }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: max(60, cellWidth)), spacing: 4)], spacing: 16) {
            ForEach(Array(accounts.enumerated()), id: \.element.id) { index, account in
                tile(account, index: index, count: accounts.count)
                    .onGeometryChange(for: CGRect.self) { proxy in
                        proxy.frame(in: .named(gridSpace))
                    } action: { frame in
                        if !frame.isEmpty { frames[account.id] = frame }
                    }
                    .onDrag {
                        source = account.id
                        let provider = NSItemProvider()
                        provider.registerDataRepresentation(forTypeIdentifier: ChannelDrop.type, visibility: .ownProcess) { finish in
                            finish(Data(), nil)
                            return nil
                        }
                        return provider
                    }
                    .accessibilityAdjustableAction { direction in
                        let next = index + (direction == .increment ? 1 : -1)
                        if accounts.indices.contains(next) {
                            model.moveChannel(account.id, to: accounts[next].id)
                        }
                    }
            }
        }
        .coordinateSpace(name: gridSpace)
        .contentShape(Rectangle())
        .overlay {
            if let insertion {
                Capsule().fill(Post0Design.ink).frame(width: 3, height: 62)
                    .position(insertion.point).allowsHitTesting(false)
            }
        }
        .onDrop(of: [ChannelDrop.type], delegate: ChannelDrop(
            frames: rects, rtl: direction == .rightToLeft,
            insertion: $insertion
        ) { position in
            guard let source, let from = accounts.firstIndex(where: { $0.id == source }) else { return }
            let destination = position.destination(from: from)
            withAnimation(reduceMotion ? nil : .snappy) {
                model.moveChannel(source, to: accounts[destination].id)
            }
        })
    }

    private func tile(_ account: ConnectedAccount, index: Int, count: Int) -> some View {
        let selected = model.form.isSelected(account)
        let mediaIssue = model.video.flatMap { ComposerFormState.mediaIssue($0, for: account.provider) }
        let blocked = account.availability != .ready || mediaIssue != nil
        let binding = Binding(get: { model.form.isSelected(account) }, set: { model.select(account, selected: $0) })
        return Button { binding.wrappedValue.toggle() } label: {
            VStack(spacing: 8) {
                ChannelAvatar(account: account, selected: selected)
                    .opacity(selected ? 1 : 0.48)
                Text(account.channelLabel)
                    .font(.caption.weight(selected ? .bold : .medium))
                    .foregroundStyle(selected ? Post0Design.ink : Post0Design.muted)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityRepresentation {
            Toggle("\(account.provider.displayName) account \(account.displayName), \(index + 1) of \(count)", isOn: binding)
                .accessibilityHint("Adjust to reorder channels.")
                .accessibilityIdentifier("accountToggle.\(account.id.rawValue)")
                .accessibilityHint("Swipe up or down to reorder this channel.")
        }
        .disabled(blocked && !selected)
    }
}

private struct PinBoardPicker: View {
    let account: ConnectedAccount
    let client: PublishingClient?
    @Binding var selection: String
    @State private var boards: [PinterestBoard]?
    @State private var failed = false
    @State private var refresh = UUID()

    var body: some View {
        VStack(alignment: .leading) {
            Text(account.displayName).font(.subheadline)
            if let boards, !boards.isEmpty {
                Picker("Board", selection: $selection) {
                    Text("Choose a board").tag("")
                    ForEach(boards) { Text($0.name).tag($0.id) }
                }
            } else if failed || boards != nil {
                Text(failed ? "Couldn’t load boards." : "Create a board on Pinterest, then refresh.")
                Button("Refresh boards") { refresh = UUID() }
            } else {
                ProgressView("Loading boards…")
            }
        }
        .task(id: refresh) {
            failed = false
            boards = nil
            do {
                guard let client else { throw PublishingError.rejected }
                let result = try await client.pinterestBoards(for: account.id)
                try Task.checkCancellation()
                if !selection.isEmpty && !result.contains(where: { $0.id == selection }) { selection = "" }
                boards = result
            } catch {
                if !Task.isCancelled { failed = true }
            }
        }
    }
}
