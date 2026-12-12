import XCTest
@testable import Post0

final class DomainTests: XCTestCase {
    private func video(durationSeconds: Double = 5) throws -> LocalVideo {
        try LocalVideo(
            id: VideoID("video-1"),
            fileURL: URL(fileURLWithPath: "/tmp/clip.mp4"),
            byteCount: 1_024,
            durationSeconds: durationSeconds,
            pixelWidth: 1080,
            pixelHeight: 1920
        )
    }

    private func destination(_ provider: Provider, id: String) throws -> Destination {
        let account = try ConnectedAccount(
            id: AccountID(id),
            provider: provider,
            displayName: id,
            availability: .ready
        )
        let configuration: ProviderConfiguration
        switch provider {
        case .instagram:
            configuration = .instagram(.init())
        case .tiktok:
            configuration = .tiktok(.init(
                privacy: .selfOnly,
                allowComments: false,
                allowDuet: false,
                allowStitch: false,
                brandedContent: false,
                yourBrand: false,
                discloseCommercialContent: false,
                aiGenerated: false
            ))
        case .youtube:
            configuration = .youtube(.init(title: try YouTubeTitle("Video title"), visibility: .private, madeForKids: false))
        case .facebook:
            configuration = .facebook(.init(title: nil))
        case .threads:
            configuration = .threads
        case .linkedin:
            configuration = .linkedin
        case .x:
            configuration = .x(.init(whoCanReply: .everyone))
        case .pinterest:
            configuration = .pinterest(.init(board: try PinterestBoard(id: "1", name: "Board"), title: nil))
        }
        return try Destination(account: account, configuration: configuration)
    }

    func testPinterestBoardRequiresNumericID() throws {
        XCTAssertNoThrow(try PinterestBoard(id: "549755885175", name: "Recipes"))
        XCTAssertThrowsError(try PinterestBoard(id: "", name: "Recipes"))
        XCTAssertThrowsError(try PinterestBoard(id: "Recipes", name: "Recipes"))
    }

    func testYouTubeTitleUsesFirstNonemptyLineAndUTF16Limit() throws {
        let title = try PostText(" \n  👩🏽‍💻 Café  \nDescription").suggestedYouTubeTitle().rawValue
        XCTAssertEqual(title, "👩🏽‍💻 Café")

        let supplementaryTitle = try PostText(String(repeating: "😀", count: 51)).suggestedYouTubeTitle().rawValue
        XCTAssertEqual(supplementaryTitle.utf16.count, 100)
        XCTAssertEqual(supplementaryTitle, String(repeating: "😀", count: 50))

        let boundaryTitle = try PostText(String(repeating: "a", count: 99) + "😀").suggestedYouTubeTitle().rawValue
        XCTAssertEqual(boundaryTitle.utf16.count, 99)
        XCTAssertEqual(boundaryTitle, String(repeating: "a", count: 99))
    }

    func testDraftEnforcesProviderTextLimitsUsingUTF16Length() throws {
        let cases: [(Provider, Int)] = [(.instagram, 2_200), (.tiktok, 2_000), (.youtube, 5_000)]

        for (provider, maximum) in cases {
            XCTAssertNoThrow(try DraftPost(
                video: video(),
                text: PostText(String(repeating: "a", count: maximum)),
                destinations: [destination(provider, id: provider.rawValue)]
            ))
            XCTAssertThrowsError(try DraftPost(
                video: video(),
                text: PostText(String(repeating: "a", count: maximum - 1) + "😀"),
                destinations: [destination(provider, id: provider.rawValue)]
            )) { error in
                XCTAssertEqual(error as? DomainError, .postTextTooLong(provider: provider, maximum: maximum))
            }
        }
    }

    func testInstagramReelDurationCannotExceed180Seconds() throws {
        let instagram = try destination(.instagram, id: "ig")

        XCTAssertNoThrow(try DraftPost(video: video(durationSeconds: 180), text: PostText("Post"), destinations: [instagram]))
        XCTAssertThrowsError(try DraftPost(video: video(durationSeconds: 180.001), text: PostText("Post"), destinations: [instagram])) { error in
            XCTAssertEqual(error as? DomainError, .videoTooLong(provider: .instagram, maximumSeconds: 180))
        }
    }

    func testYouTubeRejectsOneCharacterTitleEvenWithLongerSecondLine() throws {
        XCTAssertThrowsError(try PostText(" \n "))
        let text = try PostText("A\nA valid second line")
        XCTAssertThrowsError(try text.suggestedYouTubeTitle()) { error in
            XCTAssertEqual(error as? DomainError, .invalidYouTubeTitle)
        }
        XCTAssertThrowsError(try YouTubeTitle("A"))
        XCTAssertThrowsError(try YouTubeTitle(String(repeating: "a", count: 101)))
    }

    func testDraftRequiresUniqueReadyMatchingDestinations() throws {
        let instagram = try destination(.instagram, id: "ig")
        XCTAssertThrowsError(try DraftPost(video: video(), text: PostText("Post"), destinations: []))
        XCTAssertThrowsError(try DraftPost(video: video(), text: PostText("Post"), destinations: [instagram, instagram])) { error in
            XCTAssertEqual(error as? DomainError, .duplicateDestination)
        }
        let unavailable = try ConnectedAccount(id: AccountID("blocked"), provider: .instagram, displayName: "Blocked", availability: .reconnectRequired)
        XCTAssertThrowsError(try Destination(account: unavailable, configuration: .instagram(.init())))
        XCTAssertThrowsError(try Destination(account: instagram.account, configuration: .youtube(.init(title: try YouTubeTitle("Video title"), visibility: .private, madeForKids: false))))
    }

    func testDraftAcceptsOneTextForAllThreeMatchingProviders() throws {
        let destinations = try [
            destination(.instagram, id: "ig"),
            destination(.tiktok, id: "tt"),
            destination(.youtube, id: "yt")
        ]
        let draft = try DraftPost(video: video(), text: PostText("Launch video\nDetails"), destinations: destinations)
        XCTAssertEqual(draft.destinations.map(\.configuration.provider), [.instagram, .tiktok, .youtube])
    }

    func testVideoValidationRejectsNonMP4AndInvalidMetadata() throws {
        XCTAssertThrowsError(try LocalVideo(id: VideoID("v"), fileURL: URL(fileURLWithPath: "/tmp/a.mov"), byteCount: 1, durationSeconds: 1, pixelWidth: 1, pixelHeight: 1))
        XCTAssertThrowsError(try LocalVideo(id: VideoID("v"), fileURL: URL(fileURLWithPath: "/tmp/a.mp4"), byteCount: 0, durationSeconds: 1, pixelWidth: 1, pixelHeight: 1))
    }

    func testReducerKeepsAcceptedDistinctFromPublishedAndUnknown() throws {
        let ig = try destination(.instagram, id: "ig")
        let yt = try destination(.youtube, id: "yt")
        let draft = try DraftPost(video: video(), text: PostText("A valid title"), destinations: [ig, yt])
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        try state.apply(.uploadProgress(0.5))
        try state.apply(.uploadCompleted)
        try state.apply(.submissionStarted(ig.account.id))
        let postID = try PostID("post-1")
        try state.apply(.accepted(ig.account.id, postID))
        XCTAssertEqual(state.destinations[ig.account.id], .accepted(postID))
        try state.apply(.processing(ig.account.id))
        try state.apply(.published(ig.account.id))
        XCTAssertEqual(state.destinations[ig.account.id], .published(postID))
        try state.apply(.submissionStarted(yt.account.id))
        try state.apply(.outcomeUnknown(yt.account.id, nil))
        XCTAssertEqual(state.destinations[yt.account.id], .outcomeUnknown(postID: nil))
        XCTAssertThrowsError(try state.apply(.submissionStarted(yt.account.id)))
    }

    func testReducerRetainsPostIDWhenPlatformPublicationFails() throws {
        let destination = try destination(.instagram, id: "ig")
        let draft = try DraftPost(video: video(), text: PostText("Post"), destinations: [destination])
        var state = PublishState(draft: draft)
        try state.apply(.uploadStarted)
        try state.apply(.uploadCompleted)
        try state.apply(.submissionStarted(destination.account.id))
        let postID = try PostID("post-1")
        try state.apply(.accepted(destination.account.id, postID))
        try state.apply(.failed(destination.account.id, "Provider rejected the post", .inspectStatus))

        XCTAssertEqual(
            state.destinations[destination.account.id],
            .failed(postID: postID, reason: "Provider rejected the post", recovery: .inspectStatus)
        )
    }

    func testReducerRejectsSubmissionBeforeUpload() throws {
        let account = try destination(.instagram, id: "ig")
        let draft = try DraftPost(video: video(), text: PostText("Post"), destinations: [account])
        var state = PublishState(draft: draft)
        XCTAssertThrowsError(try state.apply(.submissionStarted(account.account.id)))
    }
}
