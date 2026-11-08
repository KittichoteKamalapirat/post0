import AVKit
import PhotosUI
import SwiftUI

@MainActor
struct ComposerView: View {
    @Environment(\.colorScheme) private var colorScheme
    @ObservedObject var model: ComposerViewModel
    let onVideoSelected: ComposerViewModel.VideoImportAction
    let onTikTokCapabilities: ComposerViewModel.TikTokCapabilitiesAction
    let onPublish: ComposerViewModel.PublishAction
    let onStartNewPost: @MainActor () async -> Void
    let onAddChannel: @MainActor () -> Void

    @State private var pickerItem: PhotosPickerItem?
    @State private var expandedTikTokControls: Set<AccountID> = []

    var body: some View {
        Form {
            introduction
            accountsSection
            videoSection
            textSection
            ForEach(model.selectedTikTokAccounts) { account in
                tiktokSection(for: account)
            }
            if model.form.hasSelectedAccount(for: .youtube, accounts: model.accounts) {
                youtubeSection
            }
            validationSection
            publicationProgressSection
            resultsSection
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(canvasColor)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            publishAction
        }
        .navigationTitle("New post")
        .onChange(of: pickerItem) { _, newItem in
            guard let newItem else { return }
            Task {
                await model.importVideo(newItem, using: onVideoSelected)
                pickerItem = nil
            }
        }
        .task(id: model.selectedTikTokAccounts.map(\.id)) {
            await model.loadSelectedTikTokCapabilities(using: onTikTokCapabilities)
        }
    }

    private var canvasColor: Color {
        colorScheme == .dark ? Color(uiColor: .systemGroupedBackground) : Color(red: 0.985, green: 0.980, blue: 0.970)
    }

    private var cardColor: Color {
        Color(uiColor: .secondarySystemGroupedBackground)
    }

    private var actionColor: Color {
        colorScheme == .dark ? .white : Color(red: 0.14, green: 0.16, blue: 0.18)
    }

    private var actionTextColor: Color {
        colorScheme == .dark ? .black : .white
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Create a post")
                .font(.system(.largeTitle, design: .rounded, weight: .semibold))
            Text("Choose where to share it, then add a video and write your message.")
                .font(.body)
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 10)
        .listRowInsets(EdgeInsets(top: 12, leading: 20, bottom: 4, trailing: 20))
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
    }

    private func stepHeader(_ number: Int, _ title: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text("\(number)")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(title)
                .font(.headline.weight(.semibold))
                .foregroundStyle(.primary)
        }
        .textCase(nil)
        .padding(.bottom, 3)
    }

    private var videoSection: some View {
        let pickerTitle = model.video == nil ? "Choose video" : "Replace video"
        return Section {
            if let video = model.video {
                LocalVideoPreview(video: video)
                LabeledContent("Selected", value: video.fileURL.lastPathComponent)
                    .accessibilityIdentifier("selectedVideoName")
                LabeledContent(
                    "Details",
                    value: "\(Int(video.durationSeconds.rounded())) sec · \(video.pixelWidth)×\(video.pixelHeight)"
                )
            }
            PhotosPicker(selection: $pickerItem, matching: .videos) {
                HStack(spacing: 12) {
                    Image(systemName: "video.badge.plus")
                        .font(.title3)
                    Text(pickerTitle)
                        .font(.body.weight(.medium))
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                .frame(minHeight: 48)
            }
            .disabled(model.isImportingVideo || model.isPublishing)
            .accessibilityIdentifier("chooseVideoButton")
            if model.isImportingVideo {
                ProgressView("Preparing video")
                    .accessibilityIdentifier("videoImportProgress")
            }
        } header: {
            stepHeader(2, "Video")
        }
        .listRowBackground(cardColor)
    }

    private var textSection: some View {
        Section {
            TextEditor(text: formBinding(\.text))
                .scrollContentBackground(.hidden)
                .frame(minHeight: 144)
                .accessibilityLabel("Post text")
                .accessibilityHint("Used as the Instagram caption, TikTok title, and YouTube description. The first line becomes the YouTube title.")
                .accessibilityIdentifier("postTextField")
        } header: {
            stepHeader(3, "Post text")
        } footer: {
            Text("Used across platforms. For YouTube, the first nonempty line becomes the title.")
        }
        .listRowBackground(cardColor)
    }

    private var accountsSection: some View {
        Section {
            ForEach(model.accounts) { account in
                accountRow(account)
            }
            if model.accounts.isEmpty {
                Text("Connect an Instagram, TikTok, or YouTube account to continue.")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("noConnectedAccountsMessage")
            }
            Button(action: onAddChannel) {
                Label("Add channel", systemImage: "plus")
            }
            .disabled(model.isPublishing)
            .accessibilityIdentifier("addChannelButton")
        } header: {
            stepHeader(1, "Publish to")
        }
        .listRowBackground(cardColor)
    }

    private func accountRow(_ account: ConnectedAccount) -> some View {
        Toggle(isOn: accountSelectionBinding(account)) {
            HStack(spacing: 12) {
                accountImage(account)
                VStack(alignment: .leading, spacing: 2) {
                    Text(account.displayName)
                    if account.availability != .ready {
                        Text(availabilityText(account.availability))
                            .font(.caption)
                            .foregroundStyle(Color.orange)
                    }
                }
            }
        }
        .disabled(account.availability != .ready || model.isPublishing)
        .accessibilityLabel("\(account.provider.displayName) account \(account.displayName)")
        .accessibilityHint(availabilityText(account.availability))
        .accessibilityIdentifier("accountToggle.\(account.id.rawValue)")
    }

    private func accountImage(_ account: ConnectedAccount) -> some View {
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
            .frame(width: 44, height: 44)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

            Image(account.provider.badgeAssetName)
                .resizable()
                .scaledToFit()
                .frame(width: 18, height: 18)
                .background(cardColor, in: RoundedRectangle(cornerRadius: 5, style: .continuous))
                .offset(x: 4, y: 4)
        }
        .frame(width: 48, height: 48, alignment: .topLeading)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func tiktokSection(for account: ConnectedAccount) -> some View {
        Section {
            Text(model.videoCompatibility(for: account.id).summary)
                .font(.caption)
                .foregroundStyle(.secondary)
                .accessibilityIdentifier("tiktokVideoCompatibility.\(account.id.rawValue)")
            switch model.tiktokCapabilityState(for: account.id) {
            case .idle, .loading:
                ProgressView("Loading TikTok settings")
                    .accessibilityIdentifier("tiktokCapabilitiesLoading.\(account.id.rawValue)")
            case .failed:
                Text("TikTok settings could not be loaded.")
                    .foregroundStyle(.secondary)
                Button("Retry") {
                    Task {
                        await model.retryTikTokCapabilities(
                            for: account.id,
                            using: onTikTokCapabilities
                        )
                    }
                }
                .accessibilityIdentifier("tiktokCapabilitiesRetry.\(account.id.rawValue)")
            case .loaded(let capabilities):
                Text("Posting to \(capabilities.creatorNickname)\(capabilities.creatorUsername.map { " (@\($0))" } ?? "")")
                    .font(.headline)
                    .accessibilityIdentifier("tiktokCreatorIdentity.\(account.id.rawValue)")
                tiktokControls(for: account, capabilities: capabilities)
                if !capabilities.privacyOptions.contains(.publicToEveryone) {
                    if capabilities.privacyOptions.contains(.followerOfCreator) {
                        Text("This TikTok account is private. To publish to Everyone, turn off Private account in TikTok, then tap Refresh TikTok settings.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .accessibilityIdentifier("tiktokPublicUnavailable.\(account.id.rawValue)")
                    } else {
                        Text("TikTok is not offering Public for this account.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .accessibilityIdentifier("tiktokPublicUnavailable.\(account.id.rawValue)")
                    }
                }
                Button("Refresh TikTok settings") {
                    Task {
                        await model.retryTikTokCapabilities(
                            for: account.id,
                            using: onTikTokCapabilities
                        )
                    }
                }
                .accessibilityIdentifier("tiktokCapabilitiesRefresh.\(account.id.rawValue)")
            }
        } header: {
            stepHeader(
                4 + (model.selectedTikTokAccounts.firstIndex(where: { $0.id == account.id }) ?? 0),
                "TikTok · \(account.displayName)"
            )
        }
        .listRowBackground(cardColor)
    }

    @ViewBuilder
    private func tiktokControls(for account: ConnectedAccount, capabilities: TikTokCapabilities) -> some View {
        Picker("Who can view", selection: tiktokPrivacyBinding(for: account.id)) {
            Text("Choose audience").tag(nil as TikTokPrivacy?)
            ForEach(capabilities.privacyOptions, id: \.rawValue) { privacy in
                Text(privacy.composerLabel).tag(Optional(privacy))
            }
        }
        .accessibilityIdentifier("tiktokPrivacyPicker.\(account.id.rawValue)")
        Toggle("Disclose commercial content", isOn: commercialDisclosureBinding(for: account.id))
            .accessibilityHint("Turn on if this post promotes you, a brand, product, or service.")
            .accessibilityIdentifier("tiktokCommercialDisclosureToggle.\(account.id.rawValue)")
        let settings = model.form.tiktokSettings(for: account.id)
        if settings.discloseCommercialContent {
            Text("Choose which brand this post promotes. Select one or both.")
                .font(.caption)
                .foregroundStyle(.secondary)
            Toggle("Your brand", isOn: tiktokSettingBinding(\.yourBrand, for: account.id))
                .accessibilityIdentifier("tiktokYourBrandToggle.\(account.id.rawValue)")
            Text("TikTok will label your own brand or business as Promotional content.")
                .font(.caption)
                .foregroundStyle(.secondary)
            Toggle("Branded content", isOn: tiktokSettingBinding(\.brandedContent, for: account.id))
                .disabled(settings.privacy == .selfOnly && !settings.brandedContent)
                .accessibilityIdentifier("tiktokBrandedContentToggle.\(account.id.rawValue)")
            Text(settings.privacy == .selfOnly
                ? "Branded content visibility cannot be set to private. Choose another audience."
                : "TikTok will label third-party promotion as Paid partnership.")
                .font(.caption)
                .foregroundStyle(settings.privacy == .selfOnly ? Color.orange : .secondary)
            if !settings.yourBrand && !settings.brandedContent {
                Text("Choose Your brand, Branded content, or both before publishing.")
                    .font(.caption)
                    .foregroundStyle(.orange)
            }
        }
        DisclosureGroup(isExpanded: tiktokControlsBinding(for: account.id)) {
            Toggle("Allow comments", isOn: tiktokSettingBinding(\.allowComments, for: account.id))
                .disabled(!capabilities.commentsAllowed)
                .accessibilityHint(capabilities.commentsAllowed ? "Off until you opt in." : "TikTok has disabled comments for this account.")
                .accessibilityIdentifier("tiktokAllowCommentsToggle.\(account.id.rawValue)")
            if !capabilities.commentsAllowed {
                Text("TikTok has disabled comments for this account.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Toggle("Allow Duet", isOn: tiktokSettingBinding(\.allowDuet, for: account.id))
                .disabled(!capabilities.duetAllowed)
                .accessibilityHint(capabilities.duetAllowed ? "Off until you opt in." : "TikTok has disabled Duet for this account.")
                .accessibilityIdentifier("tiktokAllowDuetToggle.\(account.id.rawValue)")
            if !capabilities.duetAllowed {
                Text("TikTok has disabled Duet for this account.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Toggle("Allow Stitch", isOn: tiktokSettingBinding(\.allowStitch, for: account.id))
                .disabled(!capabilities.stitchAllowed)
                .accessibilityHint(capabilities.stitchAllowed ? "Off until you opt in." : "TikTok has disabled Stitch for this account.")
                .accessibilityIdentifier("tiktokAllowStitchToggle.\(account.id.rawValue)")
            if !capabilities.stitchAllowed {
                Text("TikTok has disabled Stitch for this account.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Toggle("AI-generated content", isOn: tiktokSettingBinding(\.aiGenerated, for: account.id))
                .accessibilityIdentifier("tiktokAIGeneratedToggle.\(account.id.rawValue)")
        } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text("Interaction and AI controls")
                Text("Optional · all off until selected")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        tiktokDeclaration(branded: settings.brandedContent)
    }

    private func tiktokControlsBinding(for accountID: AccountID) -> Binding<Bool> {
        Binding(
            get: { expandedTikTokControls.contains(accountID) },
            set: { expanded in
                if expanded { expandedTikTokControls.insert(accountID) }
                else { expandedTikTokControls.remove(accountID) }
            }
        )
    }

    private func tiktokDeclaration(branded: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("By posting, you agree to TikTok's policies.")
            if branded {
                Link("Branded Content Policy", destination: URL(string: "https://www.tiktok.com/legal/page/global/bc-policy/en")!)
            }
            Link("Music Usage Confirmation", destination: URL(string: "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en")!)
        }
        .font(.caption)
        .accessibilityIdentifier("tiktokDeclaration")
    }

    private var youtubeSection: some View {
        Section {
            Picker("Visibility", selection: youtubeVisibilityBinding) {
                ForEach([
                    YouTubeVisibility.public,
                    .unlisted,
                    .private
                ], id: \.rawValue) { visibility in
                    Text(visibility.composerLabel).tag(visibility.rawValue)
                }
            }
            .accessibilityIdentifier("youtubeVisibilityPicker")
            Toggle("Made for kids", isOn: formBinding(\.youtubeMadeForKids))
                .accessibilityIdentifier("youtubeMadeForKidsToggle")
            LabeledContent("YouTube title") {
                Text(model.selectedYouTubeTitle ?? "Add a valid first line")
                    .foregroundStyle(model.selectedYouTubeTitle == nil ? .secondary : .primary)
                    .multilineTextAlignment(.trailing)
            }
            .accessibilityValue(model.selectedYouTubeTitle ?? "Invalid")
            .accessibilityIdentifier("youtubeDerivedTitle")
        } header: {
            stepHeader(4 + model.selectedTikTokAccounts.count, "YouTube details")
        } footer: {
            Text("The title is derived from the first nonempty line and cannot be edited separately.")
        }
        .listRowBackground(cardColor)
    }

    @ViewBuilder
    private var validationSection: some View {
        if let error = model.errorMessage {
            Section {
                Label(error, systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(.red)
                    .accessibilityIdentifier("composerError")
            }
            .listRowBackground(cardColor)
        } else if let validation = model.validationMessage {
            Section {
                Label(validation, systemImage: "info.circle")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("composerValidation")
            }
            .listRowBackground(cardColor)
        }
    }

    @ViewBuilder
    private var publicationProgressSection: some View {
        if let state = model.publishState {
            Section {
                uploadProgress(state.upload)
            } header: {
                Text("Publication progress")
                    .textCase(nil)
            }
            .listRowBackground(cardColor)
        }
    }

    private var publishAction: some View {
        VStack(spacing: 8) {
            if !model.selectedTikTokAccounts.isEmpty && !model.hasSubmitted {
                Text("Publishing expressly consents to Post0 sending this content to TikTok. TikTok may take a few minutes to process and display your post.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("tiktokConsentNotice")
            }
            if model.hasSubmitted && !model.isPublishing {
                Button {
                    Task { await onStartNewPost() }
                } label: {
                    Text("Start a new post")
                        .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.plain)
                .foregroundStyle(actionTextColor)
                .background(actionColor, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .accessibilityIdentifier("startNewPostButton")
            } else {
                Button {
                    Task { await model.publish(using: onPublish) }
                } label: {
                    HStack(spacing: 10) {
                        if model.isPublishing { ProgressView().tint(actionTextColor) }
                        Text(model.isPublishing ? "Publishing" : "Publish now")
                            .font(.body.weight(.semibold))
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.plain)
                .foregroundStyle(actionTextColor)
                .background(actionColor.opacity(model.canPublish ? 1 : 0.7), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .disabled(!model.canPublish)
                .accessibilityIdentifier("publishNowButton")
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .background(.regularMaterial)
    }

    @ViewBuilder
    private var resultsSection: some View {
        if let state = model.publishState {
            Section {
                ForEach(model.accounts.filter { state.destinations[$0.id] != nil }) { account in
                    if let destinationState = state.destinations[account.id] {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(account.provider.displayName) · \(account.displayName)")
                                .font(.headline)
                            Text(destinationStatus(destinationState))
                            if let guidance = recoveryGuidance(destinationState) {
                                Text(guidance)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("destinationResult.\(account.id.rawValue)")
                    }
                }
            } header: {
                Text("Results")
                    .font(.headline.weight(.semibold))
                    .textCase(nil)
            }
            .listRowBackground(cardColor)
        }
    }

    @ViewBuilder
    private func uploadProgress(_ state: UploadState) -> some View {
        switch state {
        case .pending:
            Text("Waiting to upload")
        case .uploading(let progress):
            ProgressView("Uploading video", value: progress, total: 1)
                .accessibilityValue("\(Int((progress * 100).rounded())) percent")
        case .uploaded:
            Label("Video uploaded", systemImage: "checkmark.circle.fill")
        case .failed:
            Label("Video upload failed", systemImage: "xmark.circle.fill")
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

    private func accountSelectionBinding(_ account: ConnectedAccount) -> Binding<Bool> {
        Binding(
            get: { model.form.isSelected(account) },
            set: { selected in model.setSelected(selected, account: account) }
        )
    }

    private func tiktokPrivacyBinding(for accountID: AccountID) -> Binding<TikTokPrivacy?> {
        Binding(
            get: { model.form.tiktokSettings(for: accountID).privacy },
            set: { privacy in
                var form = model.form
                var settings = form.tiktokSettings(for: accountID)
                settings.privacy = privacy
                form.setTikTokSettings(settings, for: accountID)
                model.form = form
            }
        )
    }

    private func tiktokSettingBinding<Value>(
        _ keyPath: WritableKeyPath<TikTokComposerSettings, Value>,
        for accountID: AccountID
    ) -> Binding<Value> {
        Binding(
            get: { model.form.tiktokSettings(for: accountID)[keyPath: keyPath] },
            set: { value in
                var form = model.form
                var settings = form.tiktokSettings(for: accountID)
                settings[keyPath: keyPath] = value
                form.setTikTokSettings(settings, for: accountID)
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

    private func commercialDisclosureBinding(for accountID: AccountID) -> Binding<Bool> {
        Binding(
            get: { model.form.tiktokSettings(for: accountID).discloseCommercialContent },
            set: { disclosed in
                var form = model.form
                var settings = form.tiktokSettings(for: accountID)
                settings.discloseCommercialContent = disclosed
                if !disclosed {
                    settings.yourBrand = false
                    settings.brandedContent = false
                }
                form.setTikTokSettings(settings, for: accountID)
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
            case .contactSupport: "Contact Post0 support before retrying."
            }
        case .outcomeUnknown:
            "Check status before retrying to avoid a duplicate post."
        default:
            nil
        }
    }
}

@MainActor
private struct LocalVideoPreview: View {
    let video: LocalVideo
    @State private var player: AVPlayer?

    var body: some View {
        Group {
            if let player {
                VideoPlayer(player: player)
            } else {
                ZStack {
                    Color.black
                    ProgressView()
                        .tint(.white)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: 220)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityLabel("Preview of selected video")
        .accessibilityIdentifier("selectedVideoPreview")
        .onAppear { player = AVPlayer(url: video.fileURL) }
        .onChange(of: video.id) { _, _ in
            player?.pause()
            player = AVPlayer(url: video.fileURL)
        }
        .onDisappear {
            player?.pause()
            player = nil
        }
    }
}

private extension Provider {
    var badgeAssetName: String {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube: "PlatformYouTube"
        }
    }
}
