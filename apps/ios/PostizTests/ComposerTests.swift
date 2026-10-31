import PhotosUI
import SwiftUI
import XCTest
@testable import Postiz

@MainActor
final class ComposerTests: XCTestCase {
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

    func testDisplayAccountsSortByLocalizedNameThenProviderThenIDWithoutMutatingCanonicalOrder() throws {
        let youtubeB = try account(.youtube, id: "youtube-b", name: "Kodoku Tennis")
        let alpha = try account(.tiktok, id: "alpha", name: "Alpha")
        let instagram = try account(.instagram, id: "instagram", name: "Kodoku Tennis")
        let youtubeA = try account(.youtube, id: "youtube-a", name: "Kodoku Tennis")
        let tiktok = try account(.tiktok, id: "tiktok", name: "Kodoku Tennis")
        let canonical = [youtubeB, alpha, tiktok, instagram, youtubeA]
        let model = ComposerViewModel(accounts: canonical)

        XCTAssertEqual(
            model.displayAccounts.map(\.id),
            [alpha.id, instagram.id, tiktok.id, youtubeA.id, youtubeB.id]
        )
        XCTAssertEqual(model.accounts.map(\.id), canonical.map(\.id))
    }

    func testReplacingAccountsPreservesSelectionsByStableID() throws {
        let instagram = try account(.instagram, id: "shared", name: "Before")
        let removed = try account(.youtube, id: "removed", name: "Removed")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: instagram)
        form.setSelected(true, account: removed)
        let model = ComposerViewModel(accounts: [instagram, removed], form: form)
        let refreshed = try account(.instagram, id: "shared", name: "After")

        model.replaceAccounts([refreshed])

        XCTAssertTrue(model.form.isSelected(refreshed))
        XCTAssertEqual(model.form.selectedAccountIDs, [refreshed.id])
    }

    func testYouTubeTitleIsDerivedAndValidatedWithoutASecondField() throws {
        let youtube = try readyAccount(.youtube, id: "yt")
        var form = ComposerFormState(text: "A")
        form.setSelected(true, account: youtube)

        XCTAssertNil(form.youtubeTitle(accounts: [youtube]))
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [youtube]), .youtubeTitleInvalid)

        form.text = "  Launch video  \nFull description"

        XCTAssertEqual(form.youtubeTitle(accounts: [youtube]), "Launch video")
        XCTAssertNil(form.validationIssue(video: try video(), accounts: [youtube]))
    }

    func testTikTokCommercialContentRequiresIdentityAndNonprivateBrandedVisibility() throws {
        let tiktok = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post")
        form.setSelected(true, account: tiktok)
        form.tiktokDiscloseCommercialContent = true

        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [tiktok]),
            .tiktokCommercialIdentityRequired
        )

        form.tiktokBrandedContent = true
        XCTAssertEqual(
            form.validationIssue(video: try video(), accounts: [tiktok]),
            .tiktokBrandedContentCannotBePrivate
        )

        form.tiktokPrivacy = .publicToEveryone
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

    func testDraftMapsSharedAndProviderSpecificSettings() throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        let youtube = try readyAccount(.youtube, id: "yt")
        var form = ComposerFormState(text: "Launch video\nDescription")
        [instagram, tiktok, youtube].forEach { form.setSelected(true, account: $0) }
        form.tiktokPrivacy = .mutualFollowFriends
        form.tiktokAllowComments = false
        form.tiktokAllowDuet = false
        form.tiktokAllowStitch = true
        form.tiktokDiscloseCommercialContent = true
        form.tiktokYourBrand = true
        form.tiktokAIGenerated = true
        form.youtubeVisibility = .unlisted
        form.youtubeMadeForKids = true

        let draft = try form.makeDraft(video: video(), accounts: [instagram, tiktok, youtube])

        XCTAssertEqual(draft.text.value, "Launch video\nDescription")
        XCTAssertEqual(draft.destinations.map(\.account.id), [instagram.id, tiktok.id, youtube.id])
        XCTAssertEqual(draft.destinations[0].configuration, .instagram)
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
            .youtube(.init(visibility: .unlisted, madeForKids: true))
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
        try account(provider, id: id, name: id.uppercased())
    }

    private func account(_ provider: Provider, id: String, name: String) throws -> ConnectedAccount {
        ConnectedAccount(id: try AccountID(id), provider: provider, displayName: name, availability: .ready)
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
