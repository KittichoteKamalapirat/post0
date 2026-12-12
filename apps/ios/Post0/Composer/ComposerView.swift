import AVKit
import PhotosUI
import SwiftUI

@MainActor
struct ComposerView: View {
    @ObservedObject var model: ComposerViewModel
    let onVideoSelected: ComposerViewModel.VideoImportAction
    let onTikTokCapabilities: ComposerViewModel.TikTokCapabilitiesAction
    let onPinterestBoards: ComposerViewModel.PinterestBoardsAction
    let onPublish: ComposerViewModel.PublishAction
    let onStartNewPost: @MainActor () async -> Void
    let onAddChannel: @MainActor () -> Void

    @State private var pickerItem: PhotosPickerItem?
    @State private var expandedTikTokControls: Set<AccountID> = []

    var body: some View {
        Form {
            introduction
            videoSection
            accountsSection
            textSection
            if model.selectedAccounts.contains(where: { $0.provider.supportsFirstComment }) {
                firstCommentSection
            }
            if !model.selectedAccounts.isEmpty {
                channelsSection
            }
            validationSection
            publicationProgressSection
            resultsSection
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Post0Design.canvas)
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
        .task(id: model.selectedPinterestAccounts.map(\.id)) {
            await model.loadSelectedPinterestBoards(using: onPinterestBoards)
        }
    }

    private var cardColor: Color { Post0Design.card }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("What are you posting?")
                .font(.system(.largeTitle, design: .rounded, weight: .semibold))
            Text("Start with your video. Post0 picks the right format for each channel.")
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
        Section {
            if let video = model.video {
                LocalVideoPreview(video: video)
                LabeledContent("Selected", value: video.fileURL.lastPathComponent)
                    .accessibilityIdentifier("selectedVideoName")
                LabeledContent(
                    "Details",
                    value: "\(Int(video.durationSeconds.rounded())) sec · \(video.pixelWidth)×\(video.pixelHeight)"
                )
                PhotosPicker(selection: $pickerItem, matching: .videos) {
                    Label("Replace video", systemImage: "arrow.triangle.2.circlepath")
                        .frame(minHeight: 44)
                }
                .disabled(model.isImportingVideo || model.isPublishing)
                .accessibilityIdentifier("chooseVideoButton")
            } else {
                PhotosPicker(selection: $pickerItem, matching: .videos) {
                    VStack(spacing: 10) {
                        Image(systemName: "video.badge.plus")
                            .font(.system(size: 30, weight: .regular))
                            .foregroundStyle(.secondary)
                        Text("Choose a video")
                            .font(.headline)
                            .foregroundStyle(.primary)
                        Text("From your photo library")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, minHeight: 168)
                    .overlay(
                        RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous)
                            .strokeBorder(style: StrokeStyle(lineWidth: 1.5, dash: [6, 5]))
                            .foregroundStyle(Post0Design.border)
                    )
                }
                .buttonStyle(.plain)
                .disabled(model.isImportingVideo || model.isPublishing)
                .accessibilityIdentifier("chooseVideoButton")
            }
            if model.isImportingVideo {
                ProgressView("Preparing video")
                    .accessibilityIdentifier("videoImportProgress")
            }
        } header: {
            stepHeader(1, "Video")
        }
        .listRowBackground(cardColor)
    }

    private var textSection: some View {
        Section {
            TextEditor(text: formBinding(\.text))
                .scrollContentBackground(.hidden)
                .frame(minHeight: 144)
                .accessibilityLabel("Caption")
                .accessibilityHint("Shared by every channel. It is the Instagram and TikTok caption and the YouTube description.")
                .accessibilityIdentifier("postTextField")
        } header: {
            stepHeader(3, "Caption")
        } footer: {
            Text("Shared by every channel. Step 4 shows where it goes on each one.")
        }
        .listRowBackground(cardColor)
    }

    private var firstCommentSection: some View {
        Section {
            TextField("First comment", text: formBinding(\.firstComment), axis: .vertical)
                .accessibilityIdentifier("firstCommentField")
        } header: {
            Text("First comment")
                .textCase(nil)
        } footer: {
            Text("Optional. Posted as a reply right after the video on \(firstCommentPlatforms). TikTok and YouTube don\u{2019}t allow it.")
        }
        .listRowBackground(cardColor)
    }

    private var firstCommentPlatforms: String {
        let names = Provider.allCases
            .filter { provider in
                provider.supportsFirstComment && model.selectedAccounts.contains(where: { $0.provider == provider })
            }
            .map(\.displayName)
        guard names.count > 1, let last = names.last else { return names.first ?? "" }
        return names.dropLast().joined(separator: ", ") + " and " + last
    }

    private var accountsSection: some View {
        Section {
            if model.accounts.isEmpty {
                Text("Connect a channel to continue.")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("noConnectedAccountsMessage")
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 14) {
                    ForEach(model.accounts) { account in
                        accountAvatar(account)
                    }
                    addChannelAvatar
                }
                .padding(.vertical, 6)
            }
        } header: {
            stepHeader(2, "Post to")
        }
        .listRowBackground(cardColor)
    }

    private func accountAvatar(_ account: ConnectedAccount) -> some View {
        let isSelected = model.form.isSelected(account)
        let isAvailable = account.availability == .ready
        return Button {
            model.setSelected(!isSelected, account: account)
        } label: {
            VStack(spacing: 6) {
                ChannelAvatar(account: account)
                    .padding(4)
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .stroke(isSelected ? Color.primary : Post0Design.border, lineWidth: isSelected ? 2 : 1)
                    )
                    .overlay(alignment: .topTrailing) {
                        if isSelected {
                            Image(systemName: "checkmark.circle.fill")
                                .font(.system(size: 18, weight: .semibold))
                                .symbolRenderingMode(.palette)
                                .foregroundStyle(Post0Design.actionText, Color.primary)
                                .background(Circle().fill(Post0Design.card).padding(1))
                                .offset(x: 6, y: -6)
                        } else if !isAvailable {
                            Image(systemName: "exclamationmark.circle.fill")
                                .font(.system(size: 18, weight: .semibold))
                                .symbolRenderingMode(.palette)
                                .foregroundStyle(.white, Color.orange)
                                .background(Circle().fill(Post0Design.card).padding(1))
                                .offset(x: 6, y: -6)
                        }
                    }
                Text(account.displayName)
                    .font(.caption.weight(isSelected ? .semibold : .regular))
                    .foregroundStyle(isSelected ? .primary : .secondary)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
                if !isAvailable {
                    Text(availabilityText(account.availability))
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.secondary)
                } else if isSelected, let format = model.formatLabel(for: account.provider) {
                    Text(format)
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 1)
                        .background(Post0Design.fill, in: Capsule())
                }
            }
            .frame(width: 80)
            .padding(.top, 6)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!isAvailable || model.isPublishing)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(account.displayName), \(account.provider.displayName)")
        .accessibilityValue(isSelected ? "Selected" : "Not selected")
        .accessibilityHint(availabilityText(account.availability))
        .accessibilityAddTraits(isSelected ? [.isToggle, .isSelected] : .isToggle)
        .accessibilityIdentifier("accountToggle.\(account.id.rawValue)")
    }

    private var addChannelAvatar: some View {
        Button(action: onAddChannel) {
            VStack(spacing: 6) {
                Image(systemName: "plus")
                    .font(.system(size: 20, weight: .medium))
                    .foregroundStyle(.secondary)
                    .frame(width: 58, height: 58)
                    .overlay(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .strokeBorder(style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
                            .foregroundStyle(Post0Design.border)
                    )
                Text("Add channel")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
            }
            .frame(width: 80)
            .padding(.top, 6)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(model.isPublishing)
        .accessibilityLabel("Add channel")
        .accessibilityIdentifier("addChannelButton")
    }

    private var channelsSection: some View {
        Section {
            ForEach(model.selectedAccounts) { account in
                if !account.provider.hasComposerSettings {
                    channelRow(account)
                        .accessibilityIdentifier("channelRow.\(account.id.rawValue)")
                } else {
                    NavigationLink {
                        ComposerChannelDetail(model: model) {
                            channelDetail(for: account)
                        }
                        .navigationTitle(account.provider.displayName)
                        .navigationBarTitleDisplayMode(.inline)
                    } label: {
                        channelRow(account)
                    }
                    .accessibilityIdentifier("channelRow.\(account.id.rawValue)")
                }
            }
        } header: {
            stepHeader(4, "Each channel")
        }
        .listRowBackground(cardColor)
    }

    private func channelRow(_ account: ConnectedAccount) -> some View {
        let readiness = model.channelReadiness(for: account)
        return HStack(spacing: 12) {
            Image(account.provider.badgeAssetName)
                .resizable()
                .scaledToFit()
                .frame(width: Post0Design.platformTileSize, height: Post0Design.platformTileSize)
                .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
                .accessibilityLabel(account.provider.displayName)
            VStack(alignment: .leading, spacing: 2) {
                Text(account.displayName)
                    .font(.body.weight(.medium))
                    .lineLimit(1)
                Text(model.channelSummary(for: account))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                if case .needsInput(let reason) = readiness {
                    Text(reason)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Post0Design.fill, in: Capsule())
                        .padding(.top, 4)
                }
            }
            Spacer(minLength: 8)
            switch readiness {
            case .ready:
                Text("Ready")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Color(red: 0.13, green: 0.48, blue: 0.33))
            case .loading:
                ProgressView()
                    .controlSize(.small)
            case .needsInput:
                EmptyView()
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func channelDetail(for account: ConnectedAccount) -> some View {
        switch account.provider {
        case .tiktok:
            tiktokSection(for: account)
        case .youtube:
            youtubeSection
        case .facebook:
            facebookSection
        case .x:
            xSection
        case .pinterest:
            pinterestSection(for: account)
        case .instagram:
            instagramSection
        case .threads, .linkedin:
            EmptyView()
        }
    }

    private var instagramSection: some View {
        Group {
            Section {
                Toggle("Trial Reel", isOn: formBinding(\.instagramTrialReel))
                    .accessibilityIdentifier("instagramTrialReelToggle")
            } footer: {
                Text("Shows the Reel to people who don\u{2019}t follow you first. You can share it with your followers later in Instagram.")
            }
            .listRowBackground(cardColor)
            Section {
                TextField("Usernames", text: formBinding(\.instagramCollaboratorsText))
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .accessibilityIdentifier("instagramCollaboratorsField")
            } header: {
                Text("Collaborators")
                    .textCase(nil)
            } footer: {
                Text("Optional. Up to \(InstagramConfiguration.maximumCollaborators) public accounts, separated by commas. The Reel appears on their profile once they accept.")
            }
            .listRowBackground(cardColor)
        }
    }

    private var facebookSection: some View {
        Section {
            TextField("Video title", text: formBinding(\.facebookTitle), axis: .vertical)
                .accessibilityIdentifier("facebookTitleField")
        } header: {
            Text("Title")
                .textCase(nil)
        } footer: {
            Text("Optional. Your caption is the video description.")
        }
        .listRowBackground(cardColor)
    }

    private var xSection: some View {
        Section {
            Picker("Who can reply", selection: formBinding(\.xReplyAudience)) {
                ForEach(XReplyAudience.allCases, id: \.self) { audience in
                    Text(audience.composerLabel).tag(audience)
                }
            }
            .accessibilityIdentifier("xReplyAudiencePicker")
        } footer: {
            Text("Your caption is the post, up to 280 characters.")
        }
        .listRowBackground(cardColor)
    }

    @ViewBuilder
    private func pinterestSection(for account: ConnectedAccount) -> some View {
        Section {
            switch model.pinterestBoardState(for: account.id) {
            case .idle, .loading:
                ProgressView("Loading boards")
            case .failed:
                Text("Pinterest boards could not be loaded.")
                    .foregroundStyle(.secondary)
                Button("Retry") {
                    Task { await model.loadPinterestBoards(for: account.id, force: true, using: onPinterestBoards) }
                }
                .accessibilityIdentifier("pinterestBoardsRetry.\(account.id.rawValue)")
            case .loaded(let boards) where boards.isEmpty:
                Text("This account has no boards. Create one in Pinterest, then retry.")
                    .foregroundStyle(.secondary)
                Button("Retry") {
                    Task { await model.loadPinterestBoards(for: account.id, force: true, using: onPinterestBoards) }
                }
            case .loaded(let boards):
                Picker("Board", selection: pinterestBoardBinding(for: account.id)) {
                    Text("Choose a board").tag(nil as PinterestBoard?)
                    ForEach(boards) { board in
                        Text(board.name).tag(Optional(board))
                    }
                }
                .accessibilityIdentifier("pinterestBoardPicker.\(account.id.rawValue)")
            }
        } header: {
            Text("Your caption is the Pin description.")
                .textCase(nil)
        } footer: {
            Text("Board is required.")
        }
        .listRowBackground(cardColor)
        Section {
            TextField("Pin title", text: formBinding(\.pinterestTitle), axis: .vertical)
                .accessibilityIdentifier("pinterestTitleField")
        } header: {
            Text("Title")
                .textCase(nil)
        } footer: {
            Text("Optional. Shown in bold above the Pin. \(model.form.pinterestTitle.utf16.count) / \(ComposerFormState.pinterestTitleMaximum)")
        }
        .listRowBackground(cardColor)
    }

    private func pinterestBoardBinding(for accountID: AccountID) -> Binding<PinterestBoard?> {
        Binding(
            get: { model.form.pinterestBoardByAccount[accountID] },
            set: { board in
                var form = model.form
                form.pinterestBoardByAccount[accountID] = board
                model.form = form
            }
        )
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
            Text("Your caption is the TikTok caption. TikTok has no separate title for videos.")
                .textCase(nil)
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
                ? "Branded content can\u{2019}t be visible to Only me. Choose another audience."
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
                Text("Optional. All off until you turn them on.")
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

    @ViewBuilder
    private var youtubeSection: some View {
        Section {
            TextField("YouTube title", text: youtubeTitleBinding, axis: .vertical)
                .accessibilityIdentifier("youtubeTitleField")
            if model.form.youtubeTitleOverride != nil, model.form.suggestedYouTubeTitle != nil {
                Button("Use the caption\u{2019}s first line") {
                    var form = model.form
                    form.youtubeTitleOverride = nil
                    model.form = form
                }
                .accessibilityIdentifier("youtubeTitleReset")
            }
        } header: {
            Text("Title")
                .textCase(nil)
        } footer: {
            Text(model.form.youtubeTitleOverride == nil
                ? "Suggested from your caption\u{2019}s first line. Your caption is the description. Required, 2 to 100 characters."
                : "Your caption is the description. Required, 2 to 100 characters.")
        }
        .listRowBackground(cardColor)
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
        }
        .listRowBackground(cardColor)
    }

    private var youtubeTitleBinding: Binding<String> {
        Binding(
            get: { model.form.youtubeTitleText },
            set: { value in
                var form = model.form
                form.youtubeTitleOverride = value
                model.form = form
            }
        )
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
                }
                .buttonStyle(Post0PrimaryButtonStyle())
                .accessibilityIdentifier("startNewPostButton")
            } else {
                Button {
                    Task { await model.publish(using: onPublish) }
                } label: {
                    HStack(spacing: 10) {
                        if model.isPublishing { ProgressView().tint(Post0Design.actionText) }
                        Text(model.isPublishing ? "Publishing\u{2026}" : "Publish now")
                    }
                }
                .buttonStyle(Post0PrimaryButtonStyle())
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
                        HStack(alignment: .top, spacing: 12) {
                            ChannelAvatar(account: account, size: 36)
                            VStack(alignment: .leading, spacing: 4) {
                            Text(account.displayName)
                                .font(.headline)
                            Text(destinationStatus(destinationState))
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(destinationColor(destinationState))
                            if let guidance = recoveryGuidance(destinationState) {
                                Text(guidance)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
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
            "Reconnect"
        case .unavailable(let reason):
            reason
        }
    }

    private func destinationStatus(_ state: DestinationState) -> String {
        switch state {
        case .pending: "Waiting"
        case .submitting: "Sending to platform"
        case .accepted: "Sent to Post0"
        case .processing: "Processing on platform"
        case .published: "Published"
        case .failed(_, let reason, _): reason
        case .outcomeUnknown: "Not confirmed yet"
        case .cancelled: "Cancelled"
        }
    }

    private func destinationColor(_ state: DestinationState) -> Color {
        switch state {
        case .published: Color(red: 0.13, green: 0.48, blue: 0.33)
        case .failed: Post0Design.accent
        default: .secondary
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

/// A channel's profile picture with its platform badge at the bottom right,
/// as on the web. The badge is never faded, recoloured or below 20pt.
struct ChannelAvatar: View {
    let account: ConnectedAccount
    var size: CGFloat = 50

    var body: some View {
        let badge = max(Post0Design.platformBadgeSize, size * 0.42)
        ZStack(alignment: .bottomTrailing) {
            AsyncImage(url: account.profileImageURL) { phase in
                if case .success(let image) = phase {
                    image.resizable().scaledToFill()
                } else {
                    Image(systemName: "person.fill")
                        .font(.system(size: size * 0.42, weight: .regular))
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Post0Design.fill)
                }
            }
            .frame(width: size, height: size)
            .clipShape(RoundedRectangle(cornerRadius: size * 0.24, style: .continuous))

            Image(account.provider.badgeAssetName)
                .resizable()
                .scaledToFit()
                .frame(width: badge, height: badge)
                .clipShape(RoundedRectangle(cornerRadius: badge * 0.25, style: .continuous))
                .padding(1.5)
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: badge * 0.25 + 1.5, style: .continuous))
                .offset(x: badge * 0.3, y: badge * 0.3)
        }
        .frame(width: size, height: size)
        .padding(.trailing, badge * 0.3)
        .padding(.bottom, badge * 0.3)
        .accessibilityHidden(true)
    }
}

/// Observes the model so a pushed channel screen updates as its settings change.
@MainActor
private struct ComposerChannelDetail<Content: View>: View {
    @ObservedObject var model: ComposerViewModel
    @ViewBuilder let content: () -> Content

    var body: some View {
        Form { content() }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Post0Design.canvas)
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
    var hasComposerSettings: Bool {
        switch self {
        case .instagram, .tiktok, .youtube, .facebook, .x, .pinterest: true
        case .threads, .linkedin: false
        }
    }
}
