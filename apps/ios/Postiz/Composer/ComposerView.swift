import PhotosUI
import SwiftUI

@MainActor
struct ComposerView: View {
    @ObservedObject var model: ComposerViewModel
    let onVideoSelected: ComposerViewModel.VideoImportAction
    let onPublish: ComposerViewModel.PublishAction
    let onStartNewPost: @MainActor () async -> Void
    let onAddChannel: @MainActor () -> Void
    var onReview: (@MainActor () -> Void)? = nil
    var onSchedule: (@MainActor () -> Void)? = nil

    @State private var pickerItem: PhotosPickerItem?

    var body: some View {
        Form {
            introduction
            accountsSection
            videoSection
            textSection
            if model.form.hasSelectedAccount(for: .tiktok, accounts: model.accounts) {
                tiktokSection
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
        .navigationTitle(onReview == nil ? "New post" : "")
        .onChange(of: pickerItem) { _, newItem in
            guard let newItem else { return }
            Task {
                await model.importVideo(newItem, using: onVideoSelected)
                pickerItem = nil
            }
        }
    }

    private var canvasColor: Color {
        Color(red: 0.985, green: 0.980, blue: 0.970)
    }

    private var cardColor: Color {
        Color(uiColor: .secondarySystemGroupedBackground)
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 8) {
            if onReview != nil {
                VStack(alignment: .leading, spacing: 9) {
                    Text("2 of 3 · Create")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    HStack(spacing: 7) {
                        ForEach(1...3, id: \.self) { item in
                            Capsule()
                                .fill(item <= 2 ? Color.black : Color.black.opacity(0.10))
                                .frame(height: 5)
                        }
                    }
                }
                .padding(.bottom, 11)
            }
            Text(onReview == nil ? "Create a post" : "Create your first post")
                .font(.system(.largeTitle, design: .rounded, weight: .semibold))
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
            ForEach(model.displayAccounts) { account in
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
                .background(Color(uiColor: .secondarySystemGroupedBackground))
                .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 5, style: .continuous)
                        .stroke(Color(uiColor: .secondarySystemGroupedBackground), lineWidth: 2)
                }
                .offset(x: 4, y: 4)
        }
        .frame(width: 48, height: 48, alignment: .topLeading)
        .accessibilityHidden(true)
    }

    private var tiktokSection: some View {
        Section {
            Picker("Who can view", selection: tiktokPrivacyBinding) {
                ForEach([
                    TikTokPrivacy.publicToEveryone,
                    .mutualFollowFriends,
                    .followerOfCreator,
                    .selfOnly
                ], id: \.rawValue) { privacy in
                    Text(privacy.composerLabel).tag(privacy.rawValue)
                }
            }
            .accessibilityIdentifier("tiktokPrivacyPicker")
            Toggle("Allow comments", isOn: formBinding(\.tiktokAllowComments))
                .accessibilityIdentifier("tiktokAllowCommentsToggle")
            Toggle("Allow Duet", isOn: formBinding(\.tiktokAllowDuet))
                .accessibilityIdentifier("tiktokAllowDuetToggle")
            Toggle("Allow Stitch", isOn: formBinding(\.tiktokAllowStitch))
                .accessibilityIdentifier("tiktokAllowStitchToggle")
            Toggle("Disclose commercial content", isOn: commercialDisclosureBinding)
                .accessibilityIdentifier("tiktokCommercialDisclosureToggle")
            Toggle("Your brand", isOn: formBinding(\.tiktokYourBrand))
                .disabled(!model.form.tiktokDiscloseCommercialContent)
                .accessibilityIdentifier("tiktokYourBrandToggle")
            Toggle("Branded content", isOn: formBinding(\.tiktokBrandedContent))
                .disabled(!model.form.tiktokDiscloseCommercialContent)
                .accessibilityIdentifier("tiktokBrandedContentToggle")
            Toggle("AI-generated content", isOn: formBinding(\.tiktokAIGenerated))
                .accessibilityIdentifier("tiktokAIGeneratedToggle")
        } header: {
            stepHeader(4, "TikTok details")
        }
        .listRowBackground(cardColor)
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
            stepHeader(model.form.hasSelectedAccount(for: .tiktok, accounts: model.accounts) ? 5 : 4, "YouTube details")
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
        if model.publishState != nil {
            Section {
                if let state = model.publishState {
                    uploadProgress(state.upload)
                }
            } header: {
                Text("Publication progress")
                    .textCase(nil)
            }
            .listRowBackground(cardColor)
        }
    }

    private var publishAction: some View {
        VStack(spacing: 8) {
            if model.hasSubmitted && !model.isPublishing {
                Button {
                    Task { await onStartNewPost() }
                } label: {
                    Text("Start a new post")
                        .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.plain)
                .foregroundStyle(.white)
                .background(Post0Design.ink, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .accessibilityIdentifier("startNewPostButton")
            } else if let onReview {
                if let onSchedule {
                    Button("Schedule for later") { onSchedule() }
                        .font(.subheadline.weight(.semibold))
                        .accessibilityIdentifier("onboardingScheduleButton")
                }
                Button(action: onReview) {
                    Text("Review post")
                    .font(.body.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(Post0PrimaryButtonStyle())
                .disabled(!model.canPublish)
                .accessibilityIdentifier("onboardingReviewButton")
            } else {
                Button {
                    Task { await model.publish(using: onPublish) }
                } label: {
                    HStack(spacing: 10) {
                        if model.isPublishing { ProgressView().tint(.white) }
                        Text(model.isPublishing ? "Publishing" : "Publish now")
                            .font(.body.weight(.semibold))
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                }
                .buttonStyle(.plain)
                .foregroundStyle(.white)
                .background(Post0Design.ink.opacity(model.canPublish ? 1 : 0.7), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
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
                .accessibilityIdentifier("composerUploadProgress")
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
            set: { selected in
                var form = model.form
                form.setSelected(selected, account: account)
                model.form = form
            }
        )
    }

    private var tiktokPrivacyBinding: Binding<String> {
        Binding(
            get: { model.form.tiktokPrivacy.rawValue },
            set: { value in
                guard let privacy = TikTokPrivacy(rawValue: value) else { return }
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

private extension Provider {
    var badgeAssetName: String {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube: "PlatformYouTube"
        }
    }
}
