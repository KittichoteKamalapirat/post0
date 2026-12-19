import XCTest
@testable import Post0

@MainActor
final class ComposerTests: XCTestCase {
    func testPinterestRequiresABoardForEachAccount() throws {
        let accounts = try ["one", "two"].map { try readyAccount(.pinterest, id: $0) }
        var form = ComposerFormState(text: "Recipe")
        form.selectedAccountIDs = Set(accounts.map(\.id))
        form.pinterestBoards = ["one": "123"]
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: accounts), .pinterestSettings)
        form.pinterestBoards?["two"] = "456"
        let draft = try form.makeDraft(video: video(), accounts: accounts)
        XCTAssertEqual(draft.destinations.map(\.configuration), [
            .pinterest(board: "123", title: nil, link: nil),
            .pinterest(board: "456", title: nil, link: nil)
        ])
    }

    func testMovingChannelPreservesOtherGroupsAndMembers() {
        var snapshot = ChannelGroupsSnapshot(organizationId: "org", revision: 2, groups: [
            ChannelGroup(id: "one", name: "One", ids: ["ig", "pinterest"]),
            ChannelGroup(id: "two", name: "Two", ids: ["yt"]),
            ChannelGroup(id: "three", name: "Three", ids: ["ig"])
        ])
        XCTAssertTrue(snapshot.move(channel: "ig", from: "one", to: "two"))
        XCTAssertEqual(snapshot.groups.map(\.ids), [["pinterest"], ["yt", "ig"], ["ig"]])
        XCTAssertFalse(snapshot.move(channel: "ig", from: "three", to: "two"))
        XCTAssertTrue(snapshot.move(channel: "ig", from: "three", to: nil))
        XCTAssertEqual(snapshot.groups.map(\.ids), [["pinterest"], ["yt", "ig"]])
    }

    func testChannelGroupSelectionAllowsOverridesAndSkipsUnavailableMembers() throws {
        let one = try readyAccount(.instagram, id: "one")
        let two = try readyAccount(.youtube, id: "two")
        let other = try readyAccount(.threads, id: "other")
        let paused = try ConnectedAccount(id: AccountID("paused"), provider: .instagram,
                                          displayName: "Paused", availability: .paused)
        let model = ComposerViewModel(accounts: [one, two, other, paused])
        let group = ChannelGroup(id: "tennis", name: "Tennis", ids: ["two", "one", "paused", "web"])
        XCTAssertEqual(group.members(in: model.accounts), [two, one, paused])
        model.select(other, selected: true)
        model.toggleGroup(group)
        XCTAssertEqual(model.form.selectedAccountIDs, [one.id, two.id, other.id])
        XCTAssertNotNil(model.selectionNotice)
        model.select(two, selected: false)
        XCTAssertEqual(model.form.selectedAccountIDs, [one.id, other.id])
        model.toggleGroup(group)
        model.toggleGroup(group)
        XCTAssertEqual(model.form.selectedAccountIDs, [other.id])
    }

    func testChannelGroupOverLimitDoesNotPartiallySelect() throws {
        let accounts = try (0...10).map { try readyAccount(.instagram, id: String($0)) }
        let model = ComposerViewModel(accounts: accounts)
        model.toggleGroup(ChannelGroup(id: "many", name: "Many", ids: accounts.map { $0.id.rawValue }))
        XCTAssertTrue(model.form.selectedAccountIDs.isEmpty)
        XCTAssertNotNil(model.selectionNotice)
    }

    func testTentativeScheduleDoesNotScheduleThePostAndResetsWithComposer() {
        let model = ComposerViewModel(accounts: [])
        model.scheduleSelection = Date().addingTimeInterval(3_600)
        XCTAssertNil(model.scheduledFor)
        _ = model.resetForNewPost()
        XCTAssertNil(model.scheduleSelection)
    }

    func testInstagramChecksEveryPhotoInItsCurrentOrder() throws {
        let photos = [(800, 1000), (1910, 1000), (799, 1000), (1911, 1000)].enumerated().map { index, size in
            LocalMedia.File(url: URL(fileURLWithPath: "/tmp/\(index).jpg"),
                            byteCount: 100, width: size.0, height: size.1)
        }
        let album = try LocalMedia(id: VideoID("slides"), photos: photos)
        let account = try readyAccount(.instagram, id: "ig")
        var form = ComposerFormState(text: "Weekend")
        form.setSelected(true, account: account)
        XCTAssertEqual(form.validationIssue(video: album, accounts: [account]), .instagramPhotoRatio(slide: 3))
        XCTAssertThrowsError(try form.makeDraft(video: album, accounts: [account]))
        XCTAssertNil(ComposerFormState.mediaIssue(album, for: .facebook))
        let model = ComposerViewModel(accounts: [account], video: album, form: form)
        model.movePhoto(photos[3].url, to: 0)
        XCTAssertEqual(model.video?.invalidInstagramSlide, 1)
        let valid = try album.replacingPhotoURLs(photos.prefix(2).map(\.url))
        XCTAssertNoThrow(try form.makeDraft(video: valid, accounts: [account]))
    }

    func testReturningWithoutEditsDoesNotPromptEvenAfterReordering() throws {
        let first = try readyAccount(.instagram, id: "ig")
        let second = try readyAccount(.youtube, id: "yt")
        let model = ComposerViewModel(accounts: [first, second], form: ComposerFormState(text: "Saved text"))
        XCTAssertFalse(model.hasUnsavedChanges)
        model.form.text += "!"
        XCTAssertTrue(model.hasUnsavedChanges)
        model.form.text = "Saved text"
        model.moveChannel(first.id, to: second.id)
        XCTAssertFalse(model.hasUnsavedChanges)
        model.select(second, selected: true)
        XCTAssertTrue(model.hasUnsavedChanges)
        model.select(second, selected: false)
        XCTAssertFalse(model.hasUnsavedChanges)
    }

    func testValidationIssuesFollowDeterministicInputOrder() throws {
        let account = try readyAccount(.instagram, id: "ig")
        var form = ComposerFormState()

        XCTAssertEqual(form.validationIssue(video: nil, accounts: [account]), .mediaRequired)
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

    func testChannelInsertionTracksGapsAndBothEndsOfWrappedRows() throws {
        let frames = (0..<7).map { i in
            CGRect(x: (i % 5) * 70, y: (i / 5) * 100, width: 66, height: 84)
        }
        let gap = try XCTUnwrap(ChannelInsertion.nearest(to: CGPoint(x: 138, y: 30), frames: frames, rtl: false))
        XCTAssertEqual(gap.point.x, 138)
        XCTAssertEqual(gap.destination(from: 0), 1)
        XCTAssertEqual(gap.destination(from: 6), 2)
        let end = try XCTUnwrap(ChannelInsertion.nearest(to: CGPoint(x: 320, y: 130), frames: frames, rtl: false))
        XCTAssertEqual(end.point, CGPoint(x: 138, y: 142))
        XCTAssertEqual(end.destination(from: 0), 6)
        let start = try XCTUnwrap(ChannelInsertion.nearest(to: CGPoint(x: 5, y: 110), frames: frames, rtl: false))
        XCTAssertEqual(start.destination(from: 6), 5)
        XCTAssertEqual(start.destination(from: 4), 4)
        XCTAssertNil(ChannelInsertion.nearest(to: .zero, frames: [], rtl: false))
    }

    func testDragOrderSurvivesReopeningWithoutChangingPublishSelection() throws {
        let first = try account(.instagram, id: "one", name: "Alpha")
        let last = try account(.youtube, id: "two", name: "Beta")
        let added = try account(.tiktok, id: "three", name: "Aaron")
        let scope = UUID().uuidString
        defer { UserDefaults.standard.removeObject(forKey: "channelOrder." + scope) }
        let model = ComposerViewModel(accounts: [first, last])
        model.channelOrderScope = scope
        model.form.setSelected(true, account: first)
        model.moveChannel(first.id, to: last.id)
        XCTAssertEqual(model.displayAccounts.map(\.id), [last.id, first.id])
        XCTAssertEqual(model.accounts.map(\.id), [first.id, last.id])
        XCTAssertEqual(model.form.selectedAccountIDs, [first.id])
        let reopened = ComposerViewModel(accounts: [first, last, added])
        reopened.channelOrderScope = scope
        XCTAssertEqual(reopened.displayAccounts.map(\.id), [last.id, first.id, added.id])
        reopened.channelOrderScope = UUID().uuidString
        XCTAssertEqual(reopened.displayAccounts.map(\.id), [added.id, first.id, last.id])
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
        form.tiktokPrivacy = .selfOnly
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

    func testAdditionalChannelsAcceptVideoAndPhotoDraftsAndEnforceCaptionLimits() throws {
        let providers: [Provider] = [.facebook, .threads, .linkedin, .x]
        let accounts = try providers.map { try readyAccount($0, id: $0.rawValue) }
        let form = ComposerFormState(text: "Weekend", selectedAccountIDs: Set(accounts.map(\.id)))
        for media in [try video(), try album(["first", "second"])] {
            let draft = try form.makeDraft(video: media, accounts: accounts)
            XCTAssertEqual(draft.destinations.map(\.configuration), [.facebook, .threads, .linkedin, .x])
        }

        for account in accounts {
            let limit = account.provider.maximumPostTextLength
            var single = ComposerFormState(text: String(repeating: "a", count: limit), selectedAccountIDs: [account.id])
            XCTAssertNil(single.validationIssue(video: try video(), accounts: [account]))
            single.text += "b"
            XCTAssertEqual(single.validationIssue(video: try video(), accounts: [account]),
                           .postTextTooLong(provider: account.provider, maximum: limit))
        }
    }

    func testYouTubeAcceptsTwentyMinuteVideo() throws {
        let account = try readyAccount(.youtube, id: "yt")
        let form = ComposerFormState(text: "Practice", selectedAccountIDs: [account.id])
        XCTAssertNil(form.validationIssue(video: try video(durationSeconds: 1200), accounts: [account]))
    }

    func testOversizedImportShowsInlineErrorAndAllowsRetry() async throws {
        let model = ComposerViewModel(accounts: [], form: ComposerFormState(text: "Practice"))
        let policy = VideoImportPolicy()
        try policy.validate(byteCount: 1_073_741_824)
        await model.importMedia {
            try policy.validate(byteCount: 1_073_741_825)
            return try video()
        }
        XCTAssertNil(model.video)
        XCTAssertTrue(model.mediaError?.contains("1 GB") == true)
        XCTAssertEqual(model.form.text, "Practice")
        await model.importMedia { try video() }
        XCTAssertNil(model.mediaError)
        XCTAssertNotNil(model.video)
    }

    func testXAndThreadsVideoLimits() throws {
        for (provider, seconds) in [(Provider.x, 140), (.threads, 300)] {
            let account = try readyAccount(provider, id: provider.rawValue)
            let form = ComposerFormState(text: "Practice", selectedAccountIDs: [account.id])
            XCTAssertNil(form.validationIssue(video: try video(durationSeconds: Double(seconds)), accounts: [account]))
            XCTAssertEqual(form.validationIssue(video: try video(durationSeconds: Double(seconds) + 0.1), accounts: [account]),
                           .videoTooLong(provider: provider, maximumSeconds: seconds))
        }
    }

    func testXSelectionSurvivesOversizedPhotoImportUntilUserTrimsAlbum() async throws {
        let x = try readyAccount(.x, id: "x")
        let model = ComposerViewModel(accounts: [x], form: ComposerFormState(text: "Serve"))
        model.select(x, selected: true)
        let photos = try album(["one", "two", "three", "four", "five"])
        await model.importMedia { photos }
        XCTAssertFalse(model.canPublish)
        XCTAssertEqual(model.form.validationIssue(video: model.video, accounts: [x]), .tooManyPhotos(provider: .x, maximum: 4))
        await model.removeMedia(photos.fileURLs[4]) { _ in XCTFail("Album is still in use") }
        XCTAssertTrue(model.form.isSelected(x))
        XCTAssertTrue(model.canPublish)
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

        form.coverMilliseconds = 250
        let draft = try form.makeDraft(video: video(), accounts: [instagram, tiktok, youtube])
        XCTAssertEqual(draft.coverMilliseconds, 250)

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
        await model.importMedia {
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

    func testRetryDoesNotSelectUnrequestedOrUnconfirmedFailures() throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        let youtube = try readyAccount(.youtube, id: "yt")
        let accounts = [instagram, tiktok, youtube]
        let form = ComposerFormState(text: "Practice", selectedAccountIDs: Set(accounts.map(\.id)), tiktokPrivacy: .selfOnly)
        let draft = try form.makeDraft(video: video(), accounts: accounts)
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        try state.apply(.uploadCompleted)
        for account in accounts { try state.apply(.submissionStarted(account.id)) }
        try state.apply(.failed(instagram.id, "Verify status", .inspectStatus))
        try state.apply(.failed(tiktok.id, "Retry", .retrySafe))
        try state.apply(.failed(youtube.id, "Edit title", .editDraft))
        let model = ComposerViewModel(accounts: accounts, video: draft.video, form: form,
                                      publishState: state, hasSubmitted: true)

        model.prepareRetry(only: [instagram.id, tiktok.id])
        XCTAssertEqual(model.form.selectedAccountIDs, [tiktok.id])
        XCTAssertNil(model.publishState)
        XCTAssertTrue(model.canPublish)
    }

    func testRetryOnlyReopensConfirmedFailuresAndDoesNotReuseSchedule() throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        let youtube = try readyAccount(.youtube, id: "yt")
        let accounts = [instagram, tiktok, youtube]
        let ids = Set(accounts.map(\.id))
        let form = ComposerFormState(text: "Match day", selectedAccountIDs: ids, tiktokPrivacy: .selfOnly)
        let draft = try form.makeDraft(video: video(), accounts: accounts)
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        try state.apply(.uploadCompleted)
        for account in accounts { try state.apply(.submissionStarted(account.id)) }
        try state.apply(.accepted(instagram.id, PostID("posted")))
        try state.apply(.published(instagram.id))
        try state.apply(.outcomeUnknown(tiktok.id, nil))
        try state.apply(.failed(youtube.id, "Check title", .editDraft))
        let model = ComposerViewModel(accounts: accounts, video: draft.video, form: form,
                                      publishState: state, hasSubmitted: true)
        model.scheduledFor = Date()

        model.prepareRetry(only: [instagram.id, tiktok.id])
        XCTAssertTrue(model.hasSubmitted)
        XCTAssertFalse(model.canPublish)

        model.prepareRetry(only: ids)
        XCTAssertEqual(model.form.selectedAccountIDs, [youtube.id])
        XCTAssertEqual(model.form.text, "Match day")
        XCTAssertNil(model.scheduledFor)
        XCTAssertTrue(model.canPublish)
    }

    func testSubscriptionPromptClearsPendingSubmissionAndPreservesDraft() async throws {
        let account = try readyAccount(.instagram, id: "ig")
        let model = ComposerViewModel(accounts: [account], video: try video())
        model.form.text = "Match day"
        model.select(account, selected: true)

        await model.publish { draft, update in
            var state = PublishState(draft: draft)
            try state.apply(.uploadStarted)
            try state.apply(.uploadCompleted)
            try state.apply(.submissionStarted(account.id))
            update(state)
            throw PublishingError.subscriptionRequired
        }

        XCTAssertNil(model.publishState)
        XCTAssertTrue(model.canPublish)
        XCTAssertTrue(model.canSaveDraft)
        XCTAssertEqual(model.form.text, "Match day")
    }

    func testSinglePhotoRemovesYouTubeAndOmitsVideoOnlyOptions() async throws {
        let youtube = try readyAccount(.youtube, id: "yt")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        let model = ComposerViewModel(accounts: [youtube, tiktok], video: try video())
        model.form.text = "Match day"
        model.form.tiktokAIGenerated = true
        model.select(youtube, selected: true)
        model.select(tiktok, selected: true)
        model.form.tiktokPrivacy = .selfOnly
        model.form.tiktokAllowDuet = true
        let photo = try album(["cover"])

        XCTAssertEqual(model.form.validationIssue(video: photo, accounts: model.accounts), .photoOnYouTube)
        model.form.coverMilliseconds = 250
        await model.importMedia { throw CancellationError() }
        XCTAssertEqual(model.form.coverMilliseconds, 250)
        await model.importMedia { photo }
        XCTAssertNil(model.form.coverMilliseconds)
        model.select(youtube, selected: true)

        XCTAssertEqual(model.form.selectedAccountIDs, [tiktok.id])
        XCTAssertTrue(model.canPublish)
        let draft = try model.form.makeDraft(video: model.video, accounts: model.accounts)
        guard case .tiktok(let settings) = draft.destinations.first?.configuration else {
            return XCTFail("Expected a TikTok destination")
        }
        XCTAssertFalse(settings.allowDuet)
        XCTAssertFalse(settings.allowStitch)
        XCTAssertFalse(settings.aiGenerated)

        await model.importMedia { try video() }
        model.select(youtube, selected: true)
        XCTAssertEqual(model.form.selectedAccountIDs, [tiktok.id, youtube.id])
        XCTAssertTrue(model.form.tiktokAllowDuet)
    }

    func testCarouselPublishesChosenOrderAfterReorderingAndRemovingAPhoto() async throws {
        let instagram = try readyAccount(.instagram, id: "ig")
        let photos = try album(["first", "second", "third"])
        let model = ComposerViewModel(accounts: [instagram], video: photos)
        model.form.text = "Serve sequence"
        model.select(instagram, selected: true)
        model.movePhoto(photos.fileURLs[2], to: 0)
        await model.removeMedia(photos.fileURLs[1]) { _ in XCTFail("Album is still in use") }
        model.scheduledFor = Date().addingTimeInterval(3_600)

        var submitted: DraftPost?
        await model.publish { draft, _ in submitted = draft }

        XCTAssertEqual(submitted?.video.fileURLs.map(\.lastPathComponent), ["third.jpg", "first.jpg"])
        XCTAssertEqual(submitted?.scheduledFor, model.scheduledFor)
        XCTAssertEqual(submitted?.text.value, "Serve sequence")
        XCTAssertFalse(model.canSaveDraft)
    }

    func testRemovingLastPhotoReleasesTheAlbumAndPreservesCaptionDraft() async throws {
        let photo = try album(["only"])
        let model = ComposerViewModel(accounts: [], video: photo)
        XCTAssertTrue(model.canSaveDraft)
        model.form.text = "Practice"
        var discarded: LocalMedia?
        await model.removeMedia(photo.fileURL) { discarded = $0 }

        XCTAssertEqual(discarded, photo)
        XCTAssertNil(model.video)
        XCTAssertTrue(model.canSaveDraft)
        XCTAssertFalse(model.canPublish)
        model.form.text = "  "
        XCTAssertFalse(model.canSaveDraft)
    }

    func testSelectingAnotherAccountKeepsTheMatchingPlatform() throws {
        let first = try readyAccount(.instagram, id: "first")
        let second = try readyAccount(.instagram, id: "second")
        let tiktok = try readyAccount(.tiktok, id: "tt")
        let model = ComposerViewModel(accounts: [first, second, tiktok])
        model.select(first, selected: true)
        model.select(tiktok, selected: true)
        model.select(second, selected: true)

        XCTAssertEqual(model.form.selectedAccountIDs, [first.id, second.id, tiktok.id])
    }

    func testTikTokDirectRequiresAudienceAndStartsWithInteractionsOff() throws {
        let account = try readyAccount(.tiktok, id: "tt")
        var form = ComposerFormState(text: "Post", selectedAccountIDs: [account.id])
        XCTAssertFalse(form.tiktokAllowComments || form.tiktokAllowDuet || form.tiktokAllowStitch)
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: [account]), .tiktokPrivacyRequired)
        form.tiktokInbox = true
        XCTAssertNoThrow(try form.makeDraft(video: video(), accounts: [account]))
    }

    func testTenAccountsOneBatchAndCustomTitle() throws {
        let accounts = try (0...10).map { try readyAccount(.youtube, id: "yt\($0)") }
        var form = ComposerFormState(text: "A", selectedAccountIDs: Set(accounts.prefix(10).map(\.id)))
        form.customYouTubeTitle = "A better title"
        let draft = try form.makeDraft(video: video(), accounts: accounts)
        XCTAssertEqual(draft.destinations.count, 10)
        XCTAssertEqual(form.youtubeTitle(accounts: accounts), "A better title")
        form.selectedAccountIDs.insert(accounts[10].id)
        XCTAssertEqual(form.validationIssue(video: try video(), accounts: accounts), .tooManyAccounts)
    }

    func testCaptionWeights() {
        XCTAssertEqual(Provider.threads.captionLength("日ก"), 6)
        XCTAssertEqual(Provider.x.captionLength("日ก👩🏾‍💻"), 5)
        XCTAssertEqual(Provider.x.captionLength("https://example.com/foo"), 23)
    }

    private func album(_ names: [String]) throws -> LocalMedia {
        try LocalMedia(id: VideoID("album"), photos: names.map {
            LocalMedia.File(url: URL(fileURLWithPath: "/tmp/\($0).jpg"), byteCount: 1_024, width: 1080, height: 1350)
        })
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
