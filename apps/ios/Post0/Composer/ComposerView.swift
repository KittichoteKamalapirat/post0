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
                            .foregroundStyle(Post0Design.muted)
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
                    .post0PinnedBar(.top)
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
                        Image(systemName: "chevron.backward")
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
        .post0NavigationBar()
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

    private var sideBySide: AnyLayout {
        typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 10))
    }

    private func labeledRow<Value: View>(_ title: String, @ViewBuilder value: () -> Value) -> some View {
        sideBySide {
            Text(title).frame(maxWidth: .infinity, alignment: .leading)
            value()
        }
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 9) {
            Text("Create your first post")
                .font(.system(.largeTitle, design: .rounded, weight: .bold))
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
                    sideBySide {
                        Text(media.fileURL.lastPathComponent)
                            .font(.subheadline.weight(.medium))
                            .lineLimit(typeSize.isAccessibilitySize ? nil : 1)
                            .truncationMode(.middle)
                            .accessibilityIdentifier("selectedVideoName")
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text("\(media.pixelWidth)×\(media.pixelHeight)")
                            .font(.footnote)
                            .foregroundStyle(Post0Design.muted)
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
        VStack(spacing: 8) {
            sideBySide {
                if model.video == nil {
                    Group {
                        Button { pickVideo = true } label: { pickerLabel("Video", symbol: "video") }
                            .accessibilityIdentifier("chooseVideoButton")
                        Button { pickPhotos = true } label: { pickerLabel("Photos", symbol: "photo.on.rectangle") }
                            .accessibilityIdentifier("choosePhotosButton")
                    }
                    .buttonStyle(.plain)
                } else {
                    Group {
                        if model.video?.isPhoto == false {
                            Button { writingCaption = false; editingCover = true } label: {
                                mediaActionLabel("Edit cover", symbol: "rectangle.stack")
                            }
                            .accessibilityIdentifier("editCover")
                        }
                        Button { writingCaption = false; replacing = true } label: {
                            mediaActionLabel("Replace media", symbol: "arrow.triangle.2.circlepath")
                        }
                        .accessibilityIdentifier("replaceMedia")
                    }
                    .buttonStyle(Post0SecondaryButtonStyle())
                }
            }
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
                .scrollContentBackground(.hidden)
                .navigationTitle("Replace media")
                .navigationBarTitleDisplayMode(.inline)
                .post0NavigationBar()
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { replacing = false }.accessibilityIdentifier("cancelReplacement")
                    }
                }
            }
            .tint(Post0Design.ink)
            .presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.height(330), .large])
            .presentationBackground(Post0Design.canvas)
        }
        .sheet(isPresented: $editingCover) {
            if let video = model.video, !video.isPhoto {
                CoverEditor(video: video, initial: model.form.coverMilliseconds) { value in
                    if model.video == video, model.canEditMedia { model.form.coverMilliseconds = value }
                }
            }
        }
    }

    private func pickerLabel(_ title: String, symbol: String) -> some View {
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
    }

    private func mediaActionLabel(_ title: String, symbol: String) -> some View {
        Label(title, systemImage: symbol)
            .lineLimit(typeSize.isAccessibilitySize ? nil : 1)
            .minimumScaleFactor(0.8)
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
                                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                            }
                            .clipShape(RoundedRectangle(cornerRadius: Post0Design.fieldRadius, style: .continuous))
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
            sideBySide {
                Text("Caption").font(.subheadline.bold())
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let maximum {
                    Text(limiting == .threads ? "\(length) / \(maximum) bytes" : "\(length) / \(maximum)")
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(length > maximum ? Post0Design.failure : Post0Design.muted)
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
                            .foregroundStyle(Post0Design.muted)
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
                    .font(.footnote).foregroundStyle(Post0Design.muted)
                    .padding(.horizontal, 5)
            }
            if model.form.hasSelectedAccount(for: .youtube, accounts: model.accounts) {
                Text("YouTube uses your first line unless you set a title below.")
                    .font(.footnote)
                    .foregroundStyle(Post0Design.muted)
                    .padding(.horizontal, 5)
            }
        }
        .padding(12)
        .post0Field()
    }

    private var accountsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            sideBySide {
                Text("Publish to").font(.title3.bold())
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(action: onAddChannel) {
                    Label("Add channel", systemImage: "plus")
                        .font(.subheadline.weight(.semibold))
                        .frame(minHeight: 44)
                }
                .accessibilityIdentifier("addChannelButton")
            }
            if model.accounts.isEmpty {
                Text("Add a channel to choose where to publish.")
                    .foregroundStyle(Post0Design.muted)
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
                                        .foregroundStyle(selected ? Post0Design.actionText : Post0Design.ink)
                                        .background(selected ? Post0Design.actionFill : Post0Design.quietFill, in: Capsule())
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
                        .font(.footnote).foregroundStyle(Post0Design.muted)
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
                            .font(.footnote).foregroundStyle(Post0Design.muted)
                    }
                }
                let selected = model.displayAccounts.filter { model.form.isSelected($0) }
                if !selected.isEmpty {
                    let names = selected.map(\.displayName)
                    let summary = names.count <= 3 && Set(names).count == names.count
                        ? "\(names.count) selected · " + names.joined(separator: ", ")
                        : "\(names.count) channels selected"
                    Button { reviewingChannels = true } label: {
                        HStack {
                            Text(summary)
                                .font(.subheadline.weight(.semibold))
                                .lineLimit(typeSize.isAccessibilitySize ? nil : 1)
                            Spacer()
                            Image(systemName: "chevron.right").font(.footnote).foregroundStyle(Post0Design.muted)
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
                        ChannelAvatar(channel: account.summary, selected: false)
                        VStack(alignment: .leading) {
                            Text(account.displayName).font(.headline)
                            Text(account.provider.displayName).font(.subheadline).foregroundStyle(Post0Design.muted)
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
                .scrollContentBackground(.hidden)
                .navigationTitle("Selected channels")
                .navigationBarTitleDisplayMode(.inline)
                .post0NavigationBar()
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { reviewingChannels = false }
                    }
                }
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
            .presentationBackground(Post0Design.canvas)
        }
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
                    sideBySide {
                        ChannelIcon(asset: provider.badgeAssetName, size: 24)
                            .frame(width: Post0Design.youtubeMinHeight * Post0Design.youtubeAspect)
                        Text("\(provider.displayName) options").font(.subheadline.bold())
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text(summary).font(.footnote).foregroundStyle(Post0Design.muted)
                    }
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
        VStack(alignment: .leading, spacing: 14) {
            labeledRow(model.tikTokAccounts.count == 1 ? "Posting as" : "Posting to") {
                Text(model.tikTokAccounts.map { model.creators[$0.id]?.nickname ?? $0.displayName }.joined(separator: ", "))
                    .lineLimit(typeSize.isAccessibilitySize ? nil : 2)
                    .multilineTextAlignment(typeSize.isAccessibilitySize ? .leading : .trailing)
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("tiktokCreatorName")
            if model.creatorLoadFailed {
                Button("Retry TikTok permissions") { Task { await model.refreshCreators() } }
                    .buttonStyle(Post0SecondaryButtonStyle())
            }
            if model.form.tiktokInbox == true {
                tiktokInboxToggle
                Text("Open the notification in your TikTok inbox to edit and publish. Add your caption in TikTok.")
                    .font(.footnote)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                directTikTokSettings
            }
        }
    }

    private var tiktokInboxToggle: some View {
        Toggle("Send to TikTok Inbox instead", isOn: Binding(
            get: { model.form.tiktokInbox == true },
            set: { model.form.tiktokInbox = $0 ? true : nil }
        ))
        .accessibilityIdentifier("tiktokInboxToggle")
    }

    // TikTok requires the creator to pick the audience themselves, with nothing preselected.
    private var tiktokAudiencePicker: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Who can view")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: typeSize.isAccessibilitySize ? 1 : model.audiences.count == 3 ? 3 : 2), spacing: 8) {
                ForEach(model.audiences, id: \.rawValue) { privacy in
                    let selected = model.form.tiktokPrivacy == privacy
                    let shape = RoundedRectangle(cornerRadius: Post0Design.fieldRadius, style: .continuous)
                    Button {
                        var form = model.form
                        form.tiktokPrivacy = privacy
                        model.form = form
                    } label: {
                        Text(privacy.composerLabel)
                            .font(.subheadline.weight(.medium))
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .foregroundStyle(selected ? Post0Design.actionText : Post0Design.ink)
                            .background(selected ? Post0Design.actionFill : Post0Design.card, in: shape)
                            .overlay(shape.stroke(selected ? Post0Design.actionFill : Post0Design.border))
                            .contentShape(shape)
                    }
                    .buttonStyle(.plain)
                    .disabled(model.form.tiktokBrandedContent && privacy == .selfOnly)
                    .accessibilityAddTraits(selected ? .isSelected : [])
                    .accessibilityIdentifier("tiktokPrivacy_\(privacy.rawValue)")
                }
            }
            if model.audiences.isEmpty && !model.creatorLoadFailed {
                Text("Loading TikTok audiences…").font(.footnote).foregroundStyle(Post0Design.muted)
            } else if model.form.tiktokPrivacy == nil && !model.audiences.isEmpty {
                Text("Choose who can view this post.").font(.footnote).foregroundStyle(Post0Design.attention)
            }
            if !model.audiences.isEmpty && !model.audiences.contains(.publicToEveryone) {
                Text("TikTok hasn’t made Everyone available for this selection. Check the privacy settings of your selected TikTok accounts.")
                    .font(.footnote).foregroundStyle(Post0Design.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("tiktokPrivacyPicker")
    }

    private var directTikTokSettings: some View {
        VStack(alignment: .leading, spacing: 14) {
            tiktokAudiencePicker
            Divider()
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
            Divider()
            tiktokInboxToggle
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
                .padding(12)
                .post0Field()
                TextField("Website link (optional)", text: Binding(
                    get: { model.form.pinLink ?? "" },
                    set: { model.form.pinLink = $0.isEmpty ? nil : $0 }
                ))
                .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                .padding(12)
                .post0Field()
                if model.video?.isPhoto == false {
                    Text("Pinterest uses the first frame as the video cover.")
                        .font(.caption).foregroundStyle(Post0Design.muted)
                }
            }
        }
    }

    private var youtubeSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            labeledRow("Visibility") {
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
            .accessibilityIdentifier("youtubeTitle")
            .padding(12)
            .post0Field()
            Text(model.selectedYouTubeTitle ?? "Add a title of 2 to 100 characters")
                .font(.footnote).foregroundStyle(Post0Design.muted)
                .accessibilityIdentifier("youtubeDerivedTitle")
        }
    }

    private var publishAction: some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            if model.hasSubmitted && !model.isPublishing {
                Button("Start a new post") {
                    Task { await onStartNewPost() }
                }
                .buttonStyle(Post0PrimaryButtonStyle())
                .accessibilityIdentifier("startNewPostButton")
            } else {
                if let onSchedule {
                    Button(action: onSchedule) {
                        Label("Schedule", systemImage: "calendar")
                    }
                    .buttonStyle(Post0SecondaryButtonStyle())
                    .disabled(!model.canEditMedia)
                    .accessibilityLabel("Schedule for later")
                    .accessibilityIdentifier(isOnboarding ? "onboardingScheduleButton" : "schedulePostButton")
                }
                Button("Review post", action: onReview)
                    .buttonStyle(Post0PrimaryButtonStyle())
                    .disabled(!model.canPublish)
                    .accessibilityIdentifier(isOnboarding ? "onboardingReviewButton" : "publishNowButton")
            }
        }
        .padding(.horizontal, Post0Design.pagePadding)
        .padding(.vertical, 12)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .post0PinnedBar(.bottom)
    }

    private func publicationStatus(_ state: PublishState) -> some View {
        let row = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        return VStack(alignment: .leading, spacing: 16) {
            uploadProgress(state.upload)
                .font(.headline)
            ForEach(model.displayAccounts) { account in
                if let result = state.destinations[account.id] {
                    Divider()
                    row {
                        ChannelAvatar(channel: account.summary, selected: false)
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(account.provider.displayName) · \(account.displayName)")
                                .font(.subheadline.bold())
                            Text(destinationStatus(result)).font(.subheadline)
                            if let guidance = recoveryGuidance(result) {
                                Text(guidance).font(.footnote).foregroundStyle(Post0Design.muted)
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("destinationResult.\(account.id.rawValue)")
                        .frame(maxWidth: .infinity, alignment: .leading)
                        if state.retryableAccounts.contains(account.id), let onRetry {
                            Button("Retry") { onRetry(account.id) }
                                .buttonStyle(Post0SecondaryButtonStyle())
                                .fixedSize(horizontal: !typeSize.isAccessibilitySize, vertical: false)
                                .disabled(model.isPublishing)
                                .accessibilityLabel("Retry \(account.provider.displayName)")
                                .accessibilityIdentifier("retryDestination.\(account.id.rawValue)")
                        } else if case .published = result {
                            Image(systemName: "checkmark.circle.fill")
                                .foregroundStyle(Post0Design.success)
                                .accessibilityHidden(true)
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
            Label {
                Text("Media uploaded")
            } icon: {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(Post0Design.success)
            }
        case .failed:
            Label {
                Text("Media upload failed")
            } icon: {
                Image(systemName: "xmark.circle.fill").foregroundStyle(Post0Design.failure)
            }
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

private extension View {
    func editorCard() -> some View {
        let shape = RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous)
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
                        .foregroundStyle(Post0Design.muted)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                        .draggable(account.id.rawValue) {
                            Label(account.displayName, systemImage: "line.3.horizontal")
                                .padding()
                                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.fieldRadius, style: .continuous))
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
        LazyVGrid(columns: ChannelTile.columns(cellWidth: cellWidth), spacing: ChannelTile.gridSpacing) {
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
            ChannelTile(channel: account.summary, selected: selected)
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
                    .foregroundStyle(failed ? Post0Design.failure : Post0Design.muted)
                Button("Refresh boards") { refresh = UUID() }
                    .buttonStyle(Post0SecondaryButtonStyle())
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
