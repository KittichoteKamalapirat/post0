import XCTest
@testable import Post0

final class DomainTests: XCTestCase {
    func testProviderIntegrationIdentifiersMatchSupportedOAuthRoutes() {
        XCTAssertEqual(Provider.instagram.integrationIdentifier, "instagram-standalone")
        XCTAssertEqual(Provider.tiktok.integrationIdentifier, "tiktok")
        XCTAssertEqual(Provider.youtube.integrationIdentifier, "youtube")
    }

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
        case .facebook: configuration = .facebook
        case .threads: configuration = .threads
        case .linkedin: configuration = .linkedin
        case .pinterest: configuration = .pinterest(board: "123", title: nil, link: nil)
        case .x: configuration = .x
        case .instagram:
            configuration = .instagram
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
            configuration = .youtube(.init(visibility: .private, madeForKids: false))
        }
        return try Destination(account: account, configuration: configuration)
    }

    func testAllEightChannelsAndMediaLimits() throws {
        let channels = try Provider.allCases.map { try destination($0, id: $0.rawValue) }
        XCTAssertEqual(channels.count, 8)
        let text = try PostText("Practice")
        XCTAssertNoThrow(try DraftPost(video: video(), text: text, destinations: channels))
        for (provider, seconds) in [(Provider.threads, 300.0), (.x, 140.0)] {
            let target = try destination(provider, id: provider.rawValue)
            XCTAssertNoThrow(try DraftPost(video: video(durationSeconds: seconds), text: text, destinations: [target]))
            XCTAssertThrowsError(try DraftPost(video: video(durationSeconds: seconds + 1), text: text, destinations: [target]))
        }
    }

    func testPhotoPostsRequireSupportedChannelsAndOneToTenDistinctLocalFiles() throws {
        let photos = (0...10).map { LocalMedia.File(url: URL(fileURLWithPath: "/tmp/\($0).jpg"),
                                                  byteCount: 5, width: 100, height: 100) }
        let id = try VideoID("album")
        let album = try LocalMedia(id: id, photos: Array(photos.prefix(10)))
        let text = try PostText("Photo post")
        let photoChannels = try Provider.allCases.filter { $0.maximumPhotoCount >= 4 }.map { try destination($0, id: $0.rawValue) }
        let four = try LocalMedia(id: id, photos: Array(photos.prefix(4)))
        XCTAssertThrowsError(try DraftPost(video: four, text: text, destinations: [destination(.pinterest, id: "pin")]))
        XCTAssertNoThrow(try DraftPost(video: four, text: text, destinations: photoChannels))
        XCTAssertThrowsError(try DraftPost(video: album, text: text, destinations: photoChannels))
        XCTAssertNoThrow(try DraftPost(video: album, text: text, destinations: [
            destination(.instagram, id: "ig"), destination(.tiktok, id: "tt")
        ]))
        XCTAssertThrowsError(try DraftPost(video: album, text: text, destinations: [destination(.youtube, id: "yt")])) {
            XCTAssertEqual($0 as? DomainError, .photoRequiresSupportedChannel)
        }
        XCTAssertThrowsError(try LocalMedia(id: id, photos: photos))
        XCTAssertThrowsError(try album.replacingPhotoURLs([]))
        XCTAssertThrowsError(try album.replacingPhotoURLs([photos[0].url, photos[0].url]))
        XCTAssertThrowsError(try album.replacingPhotoURLs([photos[10].url]))
    }

    func testYouTubeTitleUsesFirstNonemptyLineAndUTF16Limit() throws {
        let title = try PostText(" \n  👩🏽‍💻 Café  \nDescription").youtubeTitle()
        XCTAssertEqual(title, "👩🏽‍💻 Café")

        let supplementaryTitle = try PostText(String(repeating: "😀", count: 51)).youtubeTitle()
        XCTAssertEqual(supplementaryTitle.utf16.count, 100)
        XCTAssertEqual(supplementaryTitle, String(repeating: "😀", count: 50))

        let boundaryTitle = try PostText(String(repeating: "a", count: 99) + "😀").youtubeTitle()
        XCTAssertEqual(boundaryTitle.utf16.count, 99)
        XCTAssertEqual(boundaryTitle, String(repeating: "a", count: 99))
    }

    func testDraftEnforcesProviderTextLimitsUsingUTF16Length() throws {
        let cases: [(Provider, Int)] = [(.instagram, 2_200), (.tiktok, 2_000), (.youtube, 5_000),
            (.facebook, 63_206), (.threads, 500), (.linkedin, 3_000), (.x, 280)]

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
        XCTAssertThrowsError(try text.youtubeTitle()) { error in
            XCTAssertEqual(error as? DomainError, .invalidYouTubeTitle)
        }
        XCTAssertThrowsError(try DraftPost(video: video(), text: text, destinations: [destination(.youtube, id: "yt")]))
    }

    func testDraftRequiresUniqueReadyMatchingDestinations() throws {
        let instagram = try destination(.instagram, id: "ig")
        XCTAssertThrowsError(try DraftPost(video: video(), text: PostText("Post"), destinations: []))
        XCTAssertThrowsError(try DraftPost(video: video(), text: PostText("Post"), destinations: [instagram, instagram])) { error in
            XCTAssertEqual(error as? DomainError, .duplicateDestination)
        }
        let unavailable = try ConnectedAccount(id: AccountID("blocked"), provider: .instagram, displayName: "Blocked", availability: .reconnectRequired)
        XCTAssertThrowsError(try Destination(account: unavailable, configuration: .instagram))
        XCTAssertThrowsError(try Destination(account: instagram.account, configuration: .youtube(.init(visibility: .private, madeForKids: false))))
    }

    func testDraftAcceptsOneTextForAllThreeMatchingProviders() throws {
        let destinations = try [
            destination(.instagram, id: "ig"),
            destination(.tiktok, id: "tt"),
            destination(.youtube, id: "yt")
        ]
        let draft = try DraftPost(video: video(), text: PostText("Launch video\nDetails"), destinations: destinations)
        XCTAssertEqual(draft.destinations.map(\.configuration.provider), [.instagram, .tiktok, .youtube])
        XCTAssertEqual(try draft.text.youtubeTitle(), "Launch video")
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
