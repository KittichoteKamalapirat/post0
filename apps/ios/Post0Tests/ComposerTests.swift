import PhotosUI
import SwiftUI
import XCTest
@testable import Post0

@MainActor
final class ComposerTests: XCTestCase {
    func testTikTokSettingsRequirePrivacySelectionAndDisableInteractionsByDefault() throws {
        let account = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post")

        form.setSelected(true, account: account)

        let settings = form.tiktokSettings(for: account.id)
        XCTAssertNil(settings.privacy)
        XCTAssertFalse(settings.allowComments)
        XCTAssertFalse(settings.allowDuet)
        XCTAssertFalse(settings.allowStitch)
    }

    func testValidationIssuesFollowDeterministicInputOrder() throws {
        let account = try readyAccount(.instagram, id: "ig")
        var form = ComposerFormState()

        XCTAssertEqual(form.validationIssue(video: nil, accounts: [account]), .videoRequired)
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [account]), .textRequired)

        form.text = "Launch day"
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [account]), .destinationsRequired)

        form.setSelected(true, account: account)
        XCTAssertNil(form.validationIssue(video: try video(), accounts: [account]))
    }

    func testUnavailableAccountsCannotBeSelected() throws {
        let account = ConnectedAccount(
            id: try AccountID("ig"),
            provider: .instagram,
            displayName: "Studio",
            availability: .reconnectRequired
        )
        var form = ComposerFormState(text: "Post")

        form.setSelected(true, account: account)

        XCTAssertFalse(form.isSelected(account))
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [account]), .destinationsRequired)
    }

    func testYouTubeTitleIsSuggestedFromTheCaptionUntilEdited() throws {
        let youtube = try readyAccount(.youtube, id: "yt")
        var form = ComposerFormState(text: "A")
        form.setSelected(true, account: youtube)

        XCTAssertNil(form.youtubeTitle)
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [youtube]), .youtubeTitleInvalid)

        form.text = "  Launch video  \nFull description"
        XCTAssertEqual(form.youtubeTitle?.rawValue, "Launch video")
        XCTAssertNil(form.validationIssue(video: try video(), accounts: [youtube]))

        form.youtubeTitleOverride = "Behind the scenes"
        form.text = "Something else entirely"
        XCTAssertEqual(form.youtubeTitle?.rawValue, "Behind the scenes")

        form.youtubeTitleOverride = "A"
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [youtube]), .youtubeTitleInvalid)

        form.youtubeTitleOverride = nil
        XCTAssertEqual(form.youtubeTitle?.rawValue, "Something else entirely")
    }

    func testDraftSendsTheEditedYouTubeTitle() throws {
        let youtube = try readyAccount(.youtube, id: "yt")
        var form = ComposerFormState(text: "Caption first line\nMore")
        form.setSelected(true, account: youtube)
        form.youtubeTitleOverride = "My own title"

        let draft = try form.makeDraft(video: try video(), accounts: [youtube])

        guard case .youtube(let configuration) = draft.destinations.first?.configuration else {
            return XCTFail("Expected a YouTube destination")
        }
        XCTAssertEqual(configuration.title.rawValue, "My own title")
    }

    func testPinterestNeedsABoardPerAccountAndKeepsTheCaptionAsDescription() throws {
        let pinterest = try readyAccount(.pinterest, id: "pin")
        var form = ComposerFormState(text: "Fresh sourdough")
        form.setSelected(true, account: pinterest)

        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [pinterest]), .pinterestBoardRequired)

        let board = try PinterestBoard(id: "1001", name: "Recipes")
        form.pinterestBoardByAccount[pinterest.id] = board
        XCTAssertNil(form.validationIssue(video: try video(), accounts: [pinterest]))

        form.pinterestTitle = String(repeating: "a", count: 101)
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [pinterest]), .titleTooLong(provider: .pinterest, maximum: 100))

        form.pinterestTitle = "  "
        let draft = try form.makeDraft(video: try video(), accounts: [pinterest])
        XCTAssertEqual(draft.destinations.first?.configuration, .pinterest(.init(board: board, title: nil)))
        XCTAssertEqual(draft.text.value, "Fresh sourdough")

        form.setSelected(false, account: pinterest)
        XCTAssertNil(form.pinterestBoardByAccount[pinterest.id])
    }

    func testXUsesTheChosenReplyAudienceAndItsCharacterLimit() throws {
        let x = try readyAccount(.x, id: "x")
        var form = ComposerFormState(text: String(repeating: "a", count: 281))
        form.setSelected(true, account: x)
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [x]), .postTextTooLong(provider: .x, maximum: 280))

        form.text = "Short post"
        form.xReplyAudience = .verified
        let draft = try form.makeDraft(video: try video(), accounts: [x])
        XCTAssertEqual(draft.destinations.first?.configuration, .x(.init(whoCanReply: .verified)))
    }

    func testTikTokCommercialContentRequiresIdentityAndNonprivateBrandedVisibility() throws {
        let tiktok = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: tiktok)
        var settings = form.tiktokSettings(for: tiktok.id)
        settings.privacy = .selfOnly
        settings.discloseCommercialContent = true
        form.setTikTokSettings(settings, for: tiktok.id)

        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [tiktok]),
            .tiktokCommercialIdentityRequired
        )

        settings.brandedContent = true
        form.setTikTokSettings(settings, for: tiktok.id)
        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [tiktok]),
            .tiktokBrandedContentCannotBePrivate
        )

        settings.privacy = .publicToEveryone
        form.setTikTokSettings(settings, for: tiktok.id)
        XCTAssertNil(form.validationIssue(video: try video(), accounts: [tiktok]))
    }

    func testProviderTextAndInstagramDurationLimitsAreVisibleBeforePublishing() throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: String(repeating: "a", count: 2_001))
        form.setSelected(true, account: tiktok)

        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [tiktok]),
            .postTextTooLong(provider: .tiktok, maximum: 2_000)
        )

        form = ComposerFormState(text: "Post")
        form.setSelected(true, account: instagram)
        XCTAssertEqual(
            form.validationIssue(video: try video(durationSeconds: 181), accounts: [instagram]),
            .videoTooLong(provider: .instagram, maximumSeconds: 180)
        )
    }

    func testInstagramTrialReelCollaboratorsAndFirstCommentReachTheDraft() throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let youtube = try readyAccount(.youtube, id: "yt")
        var form = ComposerFormState(text: "Launch video")
        [instagram, youtube].forEach { form.setSelected(true, account: $0) }
        form.instagramTrialReel = true
        form.instagramCollaboratorsText = "@studio, friend  partner"
        form.firstComment = "  Recipe in bio  "

        let draft = try form.makeDraft(video: video(), accounts: [instagram, youtube])

        XCTAssertEqual(
            draft.destinations[0].configuration,
            .instagram(.init(trialReel: true, collaborators: ["studio", "friend", "partner"]))
        )
        XCTAssertEqual(draft.firstComment?.value, "Recipe in bio")

        form.instagramCollaboratorsText = "a, b, c, d"
        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [instagram, youtube]),
            .instagramTooManyCollaborators(maximum: 3)
        )
    }

    func testFirstCommentIsCheckedAgainstPlatformsThatPostIt() throws {
        let x = try readyAccount(.x, id: "x")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: x)
        form.firstComment = String(repeating: "a", count: 281)

        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [x]),
            .firstCommentTooLong(provider: .x, maximum: 280)
        )
    }

    func testDraftMapsSharedAndProviderSpecificSettings() throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        let youtube = try readyAccount(.youtube, id: "yt")
        var form = ComposerFormState(text: "Launch video\nDescription")
        [instagram, tiktok, youtube].forEach { form.setSelected(true, account: $0) }
        var settings = form.tiktokSettings(for: tiktok.id)
        settings.privacy = .mutualFollowFriends
        settings.allowStitch = true
        settings.discloseCommercialContent = true
        settings.yourBrand = true
        settings.aiGenerated = true
        form.setTikTokSettings(settings, for: tiktok.id)
        form.youtubeVisibility = .unlisted
        form.youtubeMadeForKids = true

        let draft = try form.makeDraft(video: video(), accounts: [instagram, tiktok, youtube])

        XCTAssertEqual(draft.text.value, "Launch video\nDescription")
        XCTAssertEqual(draft.destinations.map(\.account.id), [instagram.id, tiktok.id, youtube.id])
        XCTAssertEqual(draft.destinations[0].configuration, .instagram(.init()))
        XCTAssertEqual(
            draft.destinations[1].configuration,
            .tiktok(.init(
                privacy: .mutualFollowFriends,
                allowComments: false,
                allowDuet: false,
                allowStitch: true,
                brandedContent: false,
                yourBrand: true,
                discloseCommercialContent: true,
                aiGenerated: true
            ))
        )
        XCTAssertEqual(
            draft.destinations[2].configuration,
            .youtube(.init(title: try YouTubeTitle("Launch video"), visibility: .unlisted, madeForKids: true))
        )
    }

    func testDraftMapsTikTokSettingsByAccountID() throws {
        let first = try readyAccount(.tiktok, id: "tt-one")
        let second = try readyAccount(.tiktok, id: "tt-two")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: first)
        form.setSelected(true, account: second)
        form.setTikTokSettings(
            TikTokComposerSettings(privacy: .publicToEveryone, allowComments: true),
            for: first.id
        )
        form.setTikTokSettings(
            TikTokComposerSettings(privacy: .selfOnly, allowDuet: true),
            for: second.id
        )

        let draft = try form.makeDraft(video: video(), accounts: [first, second])

        XCTAssertEqual(
            draft.destinations.map(\.configuration),
            [
                .tiktok(.init(
                    privacy: .publicToEveryone,
                    allowComments: true,
                    allowDuet: false,
                    allowStitch: false,
                    brandedContent: false,
                    yourBrand: false,
                    discloseCommercialContent: false,
                    aiGenerated: false
                )),
                .tiktok(.init(
                    privacy: .selfOnly,
                    allowComments: false,
                    allowDuet: true,
                    allowStitch: false,
                    brandedContent: false,
                    yourBrand: false,
                    discloseCommercialContent: false,
                    aiGenerated: false
                ))
            ]
        )
    }

    func testViewModelAcceptsInjectedProgressAndFinalState() async throws {
        let account = try readyAccount(.instagram, id: "ig")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: account)
        let model = ComposerViewModel(accounts: [account], video: try video(), form: form)

        await model.publish { draft, update in
            var state = PublishState(draft: draft)
            try state.apply(.uploadStarted)
            try state.apply(.uploadProgress(0.5))
            update(state)
            try state.apply(.uploadCompleted)
            try state.apply(.submissionStarted(account.id))
            let postID = try PostID("post-1")
            try state.apply(.accepted(account.id, postID))
            try state.apply(.published(account.id))
            update(state)
        }

        XCTAssertFalse(model.isPublishing)
        XCTAssertEqual(model.publishState?.upload, .uploaded)
        XCTAssertEqual(model.publishState?.destinations[account.id], .published(try PostID("post-1")))
        XCTAssertNil(model.errorMessage)
        XCTAssertFalse(model.canPublish)

        let previousVideo = model.resetForNewPost()
        XCTAssertEqual(previousVideo?.id, try VideoID("video-1"))
        XCTAssertFalse(model.hasSubmitted)
        XCTAssertNil(model.video)
        XCTAssertNil(model.publishState)
    }

    func testViewModelDoesNotInvokePublishWhenInvalid() async throws {
        let account = try readyAccount(.instagram, id: "ig")
        let model = ComposerViewModel(accounts: [account], video: try video())
        var invoked = false

        await model.publish { _, _ in invoked = true }

        XCTAssertFalse(invoked)
        XCTAssertEqual(model.errorMessage, ComposerValidationIssue.textRequired.message)
    }

    func testViewModelReconcilesTikTokSettingsWithAccountCapabilities() async throws {
        let account = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: account)
        form.setTikTokSettings(
            TikTokComposerSettings(
                privacy: .publicToEveryone,
                allowComments: true,
                allowDuet: true,
                allowStitch: true
            ),
            for: account.id
        )
        let model = ComposerViewModel(accounts: [account], video: try video(), form: form)
        let capabilities = TikTokCapabilities(
            creatorNickname: "Test creator",
            creatorUsername: "test.creator",
            privacyOptions: [.selfOnly],
            commentsAllowed: false,
            duetAllowed: true,
            stitchAllowed: false,
            maximumVideoDurationSeconds: 60
        )

        await model.loadTikTokCapabilities(for: account.id) { _ in capabilities }

        XCTAssertEqual(model.tiktokCapabilityState(for: account.id), .loaded(capabilities))
        XCTAssertEqual(
            model.form.tiktokSettings(for: account.id),
            TikTokComposerSettings(privacy: nil, allowDuet: true)
        )
    }

    func testVideoCompatibilityUsesEachTikTokAccountsLiveLimit() async throws {
        let first = try readyAccount(.tiktok, id: "first")
        let second = try readyAccount(.tiktok, id: "second")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: first)
        form.setSelected(true, account: second)
        let model = ComposerViewModel(accounts: [first, second], video: try video(durationSeconds: 12), form: form)
        XCTAssertEqual(model.videoCompatibility(for: first.id), .loading(durationSeconds: 12))

        await model.loadTikTokCapabilities(for: first.id) { _ in
            TikTokCapabilities(
                creatorNickname: "First",
                creatorUsername: "first",
                privacyOptions: [.selfOnly],
                commentsAllowed: true,
                duetAllowed: false,
                stitchAllowed: false,
                maximumVideoDurationSeconds: 60
            )
        }
        await model.loadTikTokCapabilities(for: second.id) { _ in
            TikTokCapabilities(
                creatorNickname: "Second",
                creatorUsername: "second",
                privacyOptions: [.selfOnly],
                commentsAllowed: true,
                duetAllowed: false,
                stitchAllowed: false,
                maximumVideoDurationSeconds: 10
            )
        }

        XCTAssertEqual(model.videoCompatibility(for: first.id), .ready(durationSeconds: 12, maximumSeconds: 60))
        XCTAssertEqual(model.videoCompatibility(for: second.id), .overLimit(durationSeconds: 12, maximumSeconds: 10))
        XCTAssertFalse(model.canPublish)
    }

    func testViewModelIgnoresStaleTikTokCapabilityResponse() async throws {
        let account = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: account)
        let model = ComposerViewModel(accounts: [account], video: try video(), form: form)
        let stale = TikTokCapabilities(
            creatorNickname: "Test creator",
            creatorUsername: "test.creator",
            privacyOptions: [.selfOnly],
            commentsAllowed: false,
            duetAllowed: false,
            stitchAllowed: false,
            maximumVideoDurationSeconds: 30
        )
        let current = TikTokCapabilities(
            creatorNickname: "Test creator",
            creatorUsername: "test.creator",
            privacyOptions: [.publicToEveryone],
            commentsAllowed: true,
            duetAllowed: true,
            stitchAllowed: true,
            maximumVideoDurationSeconds: 60
        )
        let first = Task {
            await model.loadTikTokCapabilities(for: account.id) { _ in
                try await Task.sleep(for: .milliseconds(100))
                return stale
            }
        }
        await Task.yield()
        let second = Task {
            await model.loadTikTokCapabilities(for: account.id, force: true) { _ in
                try await Task.sleep(for: .milliseconds(10))
                return current
            }
        }

        await first.value
        await second.value

        XCTAssertEqual(model.tiktokCapabilityState(for: account.id), .loaded(current))
    }

    func testDeselectingTikTokInvalidatesCapabilitiesBeforeReselection() throws {
        let account = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: account)
        let model = ComposerViewModel(accounts: [account], video: try video(), form: form)

        model.setSelected(false, account: account)
        model.setSelected(true, account: account)

        XCTAssertEqual(model.tiktokCapabilityState(for: account.id), .idle)
        XCTAssertFalse(model.canPublish)
    }

    func testFailedVideoReplacementPreservesSubmittedGate() async throws {
        let account = try readyAccount(.instagram, id: "ig")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: account)
        let model = ComposerViewModel(accounts: [account], video: try video(), form: form)

        await model.publish { _, _ in }
        await model.importVideo(PhotosPickerItem(itemIdentifier: "replacement")) { _ in
            throw CocoaError(.fileReadCorruptFile)
        }

        XCTAssertTrue(model.hasSubmitted)
        XCTAssertFalse(model.canPublish)
        XCTAssertEqual(model.video?.id, try VideoID("video-1"))
        XCTAssertEqual(model.errorMessage, CocoaError(.fileReadCorruptFile).localizedDescription)
    }

    func testRecoveredTerminalStatusUpdatesOnlyTheMatchingResultRow() throws {
        let account = try readyAccount(.instagram, id: "ig")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: account)
        let draft = try form.makeDraft(video: video(), accounts: [account])
        let postID = try PostID("post-1")
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        try state.apply(.uploadCompleted)
        try state.apply(.submissionStarted(account.id))
        try state.apply(.accepted(account.id, postID))
        try state.apply(.processing(account.id))
        let model = ComposerViewModel(accounts: [account], video: draft.video, form: form, publishState: state)

        model.applyRecoveredStatus(.published(postID), account: account.id, postID: postID)

        XCTAssertEqual(model.publishState?.destinations[account.id], .published(postID))
        model.applyRecoveredStatus(.failed(postID: try PostID("other"), reason: "Wrong", recovery: .inspectStatus),
                                   account: account.id, postID: try PostID("other"))
        XCTAssertEqual(model.publishState?.destinations[account.id], .published(postID))
    }

    private func readyAccount(_ provider: Provider, id: String) throws -> ConnectedAccount {
        ConnectedAccount(
            id: try AccountID(id),
            provider: provider,
            displayName: id.uppercased(),
            availability: .ready
        )
    }

    private func video(durationSeconds: Double = 9.5) throws -> LocalVideo {
        try LocalVideo(
            id: VideoID("video-1"),
            fileURL: URL(fileURLWithPath: "/tmp/video.mp4"),
            byteCount: 1_024,
            durationSeconds: durationSeconds,
            pixelWidth: 1080,
            pixelHeight: 1920
        )
    }
}
