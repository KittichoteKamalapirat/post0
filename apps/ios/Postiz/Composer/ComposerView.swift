import PhotosUI
import SwiftUI

@MainActor
struct ComposerView: View {
    @ObservedObject var model: ComposerViewModel
    let onVideoSelected: ComposerViewModel.VideoImportAction
    let onPublish: ComposerViewModel.PublishAction
    let onStartNewPost: @MainActor () async -> Void

    @State private var pickerItem: PhotosPickerItem?

    var body: some View {
        Form {
            videoSection
            textSection
            accountsSection
            if model.form.hasSelectedAccount(for: .tiktok, accounts: model.accounts) {
                tiktokSection
            }
            if model.form.hasSelectedAccount(for: .youtube, accounts: model.accounts) {
                youtubeSection
            }
            validationSection
            publishSection
            resultsSection
        }
        .navigationTitle("New post")
        .onChange(of: pickerItem) { _, newItem in
            guard let newItem else { return }
            Task {
                await model.importVideo(newItem, using: onVideoSelected)
                pickerItem = nil
            }
        }
    }

    private var videoSection: some View {
        let pickerTitle = model.video == nil ? "Choose video" : "Replace video"
        return Section("Video") {
            if let video = model.video {
                LabeledContent("Selected", value: video.fileURL.lastPathComponent)
                    .accessibilityIdentifier("selectedVideoName")
                LabeledContent(
                    "Details",
                    value: "\(Int(video.durationSeconds.rounded())) sec · \(video.pixelWidth)×\(video.pixelHeight)"
                )
            }
            PhotosPicker(selection: $pickerItem, matching: .videos) {
                Label(pickerTitle, systemImage: "video.badge.plus")
            }
            .disabled(model.isImportingVideo || model.isPublishing)
            .accessibilityIdentifier("chooseVideoButton")
            if model.isImportingVideo {
                ProgressView("Preparing video")
                    .accessibilityIdentifier("videoImportProgress")
            }
        }
    }

    private var textSection: some View {
        Section {
            TextEditor(text: formBinding(\.text))
                .frame(minHeight: 120)
                .accessibilityLabel("Post text")
                .accessibilityHint("Used as the Instagram caption, TikTok title, and YouTube description. The first line becomes the YouTube title.")
                .accessibilityIdentifier("postTextField")
        } header: {
            Text("Post text")
        } footer: {
            Text("Used across platforms. For YouTube, the first nonempty line becomes the title.")
        }
    }

    private var accountsSection: some View {
        Section("Publish to") {
            ForEach(Provider.allCases, id: \.rawValue) { provider in
                let accounts = model.accounts(for: provider)
                if !accounts.isEmpty {
                    Text(provider.displayName)
                        .font(.headline)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(accounts) { account in
                        accountRow(account)
                    }
                }
            }
            if model.accounts.isEmpty {
                Text("Connect an Instagram, TikTok, or YouTube account to continue.")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("noConnectedAccountsMessage")
            }
        }
    }

    private func accountRow(_ account: ConnectedAccount) -> some View {
        Toggle(isOn: accountSelectionBinding(account)) {
            VStack(alignment: .leading, spacing: 2) {
                Text(account.displayName)
                Text(availabilityText(account.availability))
                    .font(.caption)
                    .foregroundStyle(account.availability == .ready ? .secondary : Color.orange)
            }
        }
        .disabled(account.availability != .ready || model.isPublishing)
        .accessibilityLabel("\(account.provider.displayName) account \(account.displayName)")
        .accessibilityHint(availabilityText(account.availability))
        .accessibilityIdentifier("accountToggle.\(account.id.rawValue)")
    }

    private var tiktokSection: some View {
        Section("TikTok settings") {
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
        }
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
            Text("YouTube settings")
        } footer: {
            Text("The title is derived from the first nonempty line and cannot be edited separately.")
        }
    }

    @ViewBuilder
    private var validationSection: some View {
        if let error = model.errorMessage {
            Section {
                Label(error, systemImage: "exclamationmark.triangle.fill")
                    .foregroundStyle(.red)
                    .accessibilityIdentifier("composerError")
            }
        } else if let validation = model.validationMessage {
            Section {
                Label(validation, systemImage: "info.circle")
                    .foregroundStyle(.secondary)
                    .accessibilityIdentifier("composerValidation")
            }
        }
    }

    private var publishSection: some View {
        Section {
            Button {
                Task { await model.publish(using: onPublish) }
            } label: {
                if model.isPublishing {
                    HStack {
                        ProgressView()
                        Text("Publishing")
                    }
                } else {
                    Label("Publish now", systemImage: "paperplane.fill")
                }
            }
            .disabled(!model.canPublish)
            .accessibilityIdentifier("publishNowButton")

            if let state = model.publishState {
                uploadProgress(state.upload)
            }
            if model.hasSubmitted && !model.isPublishing {
                Button("Start a new post") {
                    Task { await onStartNewPost() }
                }
                .accessibilityIdentifier("startNewPostButton")
            }
        }
    }

    @ViewBuilder
    private var resultsSection: some View {
        if let state = model.publishState {
            Section("Results") {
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
            }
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
