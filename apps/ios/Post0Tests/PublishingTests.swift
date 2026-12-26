import XCTest
@testable import Post0

@MainActor
final class PublishingTests: XCTestCase {
    private let date = Date(timeIntervalSince1970: 1_800_000_000)

    func testPublishedLinksArePostSpecificAndMatchPlatform() throws {
        for (provider, url) in [(Provider.instagram, "https://www.instagram.com/reel/Abc_12/"),
                               (.instagram, "https://instagram.com/p/Abc/"),
                               (.youtube, "https://www.youtube.com/watch?v=abcdefghijk"),
                               (.youtube, "https://youtube.com/shorts/abcdefghijk"),
                               (.facebook, "https://www.facebook.com/name/posts/pfbid123"),
                               (.facebook, "https://www.facebook.com/reel/123"),
                               (.facebook, "https://www.facebook.com/permalink.php?story_fbid=123&id=456"),
                               (.threads, "https://www.threads.net/@name/post/ABC-123"),
                               (.threads, "https://www.threads.com/@name/post/ABC-123"),
                               (.linkedin, "https://www.linkedin.com/feed/update/urn:li:share:123"),
                               (.linkedin, "https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:123"),
                               (.x, "https://twitter.com/name/status/123"),
                               (.x, "https://x.com/name/status/123"),
                               (.tiktok, "https://www.tiktok.com/@name/video/123"),
                               (.tiktok, "https://www.tiktok.com/@name/photo/123")] {
            XCTAssertEqual(PublishingWire.publishedURL(url, platform: .supported(provider))?.absoluteString, url)
        }
        for (provider, url) in [(Provider.facebook, "https://www.facebook.com/permalink.php?id=123"),
                                (.threads, "https://www.threads.net/@name"),
                                (.linkedin, "https://www.linkedin.com/in/name"),
                                (.x, "https://x.com.example.org/name/status/123")] {
            XCTAssertNil(PublishingWire.publishedURL(url, platform: .supported(provider)))
        }
        for url in ["https://www.tiktok.com/messages?lang=en", "https://www.tiktok.com/@name",
                    "https://tiktok.com.example.org/@name/video/123", "https://other@tiktok.com/@name/video/123",
                    "http://tiktok.com/@name/video/123", "https://instagram.com/p/Abc/"] {
            XCTAssertNil(PublishingWire.publishedURL(url, platform: .supported(.tiktok)))
        }
        let stamp = ISO8601DateFormatter().string(from: date)
        let payload = #"{"p":[{"i":"published","d":"\#(stamp)","s":"PUBLISHED","u":"https://www.instagram.com/p/Abc/","n":{"i":"ig","pi":"instagram-standalone"}},{"i":"queued","d":"\#(stamp)","s":"QUEUE","u":"https://www.instagram.com/p/Abc/","n":{"i":"ig","pi":"instagram-standalone"}}]}"#
        let snapshot = try PublishingWire.history(Data(payload.utf8), window: .recent(around: date), observedAt: date, configuration: config())
        XCTAssertEqual(snapshot.rows.count, 2)
        XCTAssertEqual(snapshot.rows.first?.postURL?.absoluteString, "https://www.instagram.com/p/Abc/")
        XCTAssertNil(snapshot.rows.last?.postURL)
    }

    private func config() throws -> SessionConfiguration {
        try SessionConfiguration(frontendBaseURL: URL(string: "https://post0.example")!,
                                 apiBaseURL: URL(string: "https://post0.example/api")!)
    }

    private func video(file: URL = URL(fileURLWithPath: "/tmp/video.mp4"), count: Int64 = 4) throws -> LocalVideo {
        try LocalVideo(id: VideoID("video"), fileURL: file, byteCount: count,
                       durationSeconds: 3, pixelWidth: 1080, pixelHeight: 1920)
    }

    private func destination(_ provider: Provider, id: String, configuration: ProviderConfiguration? = nil) throws -> Destination {
        let settings: ProviderConfiguration
        switch provider {
        case .instagram: settings = .instagram
        case .facebook: settings = .facebook
        case .threads: settings = .threads
        case .linkedin: settings = .linkedin
        case .pinterest: settings = .pinterest(board: "123", title: nil, link: nil)
        case .x: settings = .x
        case .youtube: settings = .youtube(.init(visibility: .private, madeForKids: false))
        case .tiktok: settings = .tiktok(.init(privacy: .publicToEveryone, allowComments: true, allowDuet: false,
                                              allowStitch: true, brandedContent: false, yourBrand: true,
                                              discloseCommercialContent: true, aiGenerated: true))
        }
        return try Destination(account: ConnectedAccount(id: AccountID(id), provider: provider,
                                                         displayName: "Test account", availability: .ready),
                               configuration: configuration ?? settings)
    }

    private func receipt() throws -> UploadedMedia {
        UploadedMedia(pinCover: .init(id: "cover", path: "https://cdn.example/cover.jpg"), local: try video(), files: [.init(id: "media", path: "https://cdn.example/video.mp4")])
    }

    func testPinterestNameHintKeepsTheHandle() throws {
        let data = Data(#"{"integrations":[{"id":"pin","identifier":"pinterest","name":"Pinterest","display":"0349example","needsDisplayName":true,"disabled":false,"inBetweenSteps":false,"refreshNeeded":false}]}"#.utf8)
        let account = try XCTUnwrap(PublishingWire.accounts(data, configuration: config()).first)
        XCTAssertEqual(account.handle, "0349example")
        XCTAssertTrue(account.needsDisplayName)
        XCTAssertTrue(account.canRefreshInfo)
    }

    func testDevWorkspaceKeepsBothInstagramAccountsAndPinterest() throws {
        let platforms = ["facebook", "instagram-standalone", "instagram-standalone", "linkedin",
                         "pinterest", "threads", "x", "youtube"]
        let rows: [[String: Any]] = platforms.enumerated().map { index, platform in
            ["id": "account-\(index)", "name": "Channel", "identifier": platform,
             "disabled": false, "inBetweenSteps": false, "refreshNeeded": false]
        }
        let data = try JSONSerialization.data(withJSONObject: ["integrations": rows])
        let accounts = try PublishingWire.accounts(data, configuration: config())
        XCTAssertEqual(accounts.map { $0.provider }, [.facebook, .instagram, .instagram, .linkedin, .pinterest, .threads, .x, .youtube])
    }

    func testAccountProjectionRecognizesInstagramAliasAndReadiness() throws {
        let data = Data("""
        {"integrations":[
          {"id":"ig","identifier":"instagram-standalone","name":"Instagram","disabled":false,"inBetweenSteps":false,"refreshNeeded":false,"token":"ignored"},
          {"id":"yt","identifier":"youtube","name":"YouTube","disabled":false,"inBetweenSteps":false,"refreshNeeded":true},
          {"id":"tt","identifier":"tiktok","name":"TikTok","disabled":true,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"x","identifier":"x","name":"X","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"fb","identifier":"facebook","name":"My Page","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"li","identifier":"linkedin","name":"LinkedIn","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"th","identifier":"threads","name":"Threads","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"pin","identifier":"pinterest","name":"Other","disabled":false,"inBetweenSteps":false,"refreshNeeded":false}
        ]}
        """.utf8)
        let accounts = try PublishingWire.accounts(data, configuration: config())
        XCTAssertEqual(accounts.map(\.provider), [.instagram, .youtube, .tiktok, .x, .facebook, .linkedin, .threads, .pinterest])
        XCTAssertEqual(accounts[0].availability, .ready)
        XCTAssertEqual(accounts[1].availability, .reconnectRequired)
        XCTAssertNotEqual(accounts[2].availability, .ready)
    }

    func testAccountPicturesResolveSafelyWithoutDroppingAccounts() throws {
        let data = Data("""
        {"integrations":[
          {"id":"relative","identifier":"instagram-standalone","name":"Relative","picture":"/uploads/avatar.jpg","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"https","identifier":"youtube","name":"HTTPS","picture":"https://cdn.example/avatar.jpg?size=small","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"trusted-http","identifier":"tiktok","name":"Trusted HTTP","picture":"http://localhost:4007/avatar.jpg","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"unsafe-http","identifier":"tiktok","name":"Unsafe HTTP","picture":"http://images.example/avatar.jpg","disabled":false,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"unsafe-scheme","identifier":"youtube","name":"Unsafe scheme","picture":"data:image/png;base64,AAAA","disabled":false,"inBetweenSteps":false,"refreshNeeded":false}
        ]}
        """.utf8)
        let localConfiguration = try SessionConfiguration(
            frontendBaseURL: URL(string: "http://localhost:4007")!,
            apiBaseURL: URL(string: "http://localhost:4007/api")!,
            environment: .localhostDevelopment
        )

        let accounts = try PublishingWire.accounts(data, configuration: localConfiguration)

        XCTAssertEqual(accounts.count, 5)
        XCTAssertEqual(accounts[0].profileImageURL?.absoluteString, "http://localhost:4007/uploads/avatar.jpg")
        XCTAssertEqual(accounts[1].profileImageURL?.absoluteString, "https://cdn.example/avatar.jpg?size=small")
        XCTAssertEqual(accounts[2].profileImageURL?.absoluteString, "http://localhost:4007/avatar.jpg")
        XCTAssertNil(accounts[3].profileImageURL)
        XCTAssertNil(accounts[4].profileImageURL)
    }

    func testIdentityScopeRequiresSafeUserAndOrganizationIdentifiers() async throws {
        let transport = PublishingStub([.response(200, "{\"id\":\"user-1\",\"orgId\":\"org-1\",\"email\":\"private@example.com\"}")])
        let client = PublishingClient(configuration: try config(), transport: transport)

        let scope = try await client.identityScope()
        XCTAssertEqual(scope, "user-1|org-1")
        XCTAssertEqual(transport.requests.first?.url?.path, "/api/user/self")

        for body in ["{}", "{\"id\":\" bad \",\"orgId\":\"org\"}"] {
            let invalid = PublishingClient(configuration: try config(), transport: PublishingStub([.response(200, body)]))
            do {
                _ = try await invalid.identityScope()
                XCTFail("Expected invalid identity scope")
            } catch let error as PublishingError {
                XCTAssertEqual(error, .invalidResponse)
            }
        }
    }

    func testMalformedAndDuplicateAccountIdentifiersFailClosed() throws {
        let configuration = try config()
        for value in ["", " bad "] {
            let data = Data("{\"integrations\":[{\"id\":\"\(value)\",\"identifier\":\"youtube\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}]}".utf8)
            XCTAssertThrowsError(try PublishingWire.accounts(data, configuration: configuration))
        }
        let item = "{\"id\":\"same\",\"identifier\":\"youtube\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}"
        XCTAssertThrowsError(try PublishingWire.accounts(Data("{\"integrations\":[\(item),\(item)]}".utf8), configuration: configuration))
    }

    func testUploadReceiptRequiresIdentifierAndSafeMP4Path() throws {
        let valid = try PublishingWire.receipt(Data("{\"id\":\"m\",\"path\":\"https://cdn.example/file.mp4\"}".utf8), isPhoto: false, configuration: config())
        XCTAssertEqual(valid.id, "m")
        for path in ["file:///tmp/file.mp4", "javascript:video.mp4", "https:/video.mp4", "https://user:pass@example.com/a.mp4", "https://example.com/file.jpg", "//evil.example/file.mp4"] {
            let data = try JSONSerialization.data(withJSONObject: ["id": "m", "path": path])
            XCTAssertThrowsError(try PublishingWire.receipt(data, isPhoto: false, configuration: config()))
        }
    }

    func testVideoCoverIsScopedToReelsAndTikTokDirectPost() throws {
        let inbox = TikTokConfiguration(privacy: .selfOnly, allowComments: false, allowDuet: false,
                                        allowStitch: false, brandedContent: false, yourBrand: false,
                                        discloseCommercialContent: false, aiGenerated: false, inbox: true)
        let channels = try Provider.allCases.map { try destination($0, id: $0.rawValue) }
            + [destination(.tiktok, id: "inbox", configuration: .tiktok(inbox))]
        var media = try receipt()
        for timestamp in [0, 1234] {
            media.coverMilliseconds = timestamp
            let data = try PublishingWire.batch(text: PostText("Test caption"), destinations: channels,
                                                media: media, date: date, scheduled: timestamp != 0)
            let payload = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
            let posts = try XCTUnwrap(payload["posts"] as? [[String: Any]])
            XCTAssertEqual(posts.count, channels.count)
            for (post, channel) in zip(posts, channels) {
                let value = try XCTUnwrap((post["value"] as? [[String: Any]])?.first)
                let file = try XCTUnwrap((value["image"] as? [[String: Any]])?.first)
                let enabled = ["instagram", "tiktok"].contains(channel.account.id.rawValue)
                XCTAssertEqual(file["thumbnailTimestamp"] as? Int, enabled ? timestamp : nil)
            }
        }
        media.coverMilliseconds = 3000
        XCTAssertThrowsError(try PublishingWire.post(text: PostText("Caption"), destination: destination(.instagram, id: "ig"),
                                                     media: media, date: date))
    }

    func testProviderMappingUsesOneTextAndCorrectSettings() throws {
        let text = try PostText("Video title\nFull caption")
        for provider in Provider.allCases {
            let body = try PublishingWire.post(text: text, destination: destination(provider, id: provider.rawValue), media: receipt(), date: date)
            let root = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
            XCTAssertEqual(root["type"] as? String, "now")
            XCTAssertEqual(root["shortLink"] as? Bool, false)
            let post = try XCTUnwrap((root["posts"] as? [[String: Any]])?.first)
            let settings = try XCTUnwrap(post["settings"] as? [String: Any])
            XCTAssertNil(settings["__type"])
            let content = try XCTUnwrap((post["value"] as? [[String: Any]])?.first)
            XCTAssertEqual(content["content"] as? String, text.value)
            XCTAssertEqual((content["image"] as? [[String: String]])?.first?["id"], "media")
            switch provider {
            case .instagram, .facebook: XCTAssertEqual(settings["post_type"] as? String, "post")
            case .linkedin: XCTAssertEqual(settings["post_as_images_carousel"] as? Bool, false)
            case .pinterest:
                XCTAssertEqual(settings["board"] as? String, "123")
                XCTAssertEqual((content["image"] as? [[String: String]])?.last?["id"], "cover")
            case .x: XCTAssertEqual(settings["who_can_reply_post"] as? String, "everyone")
            case .threads: XCTAssertTrue(settings.isEmpty)
            case .youtube:
                XCTAssertEqual(settings["title"] as? String, "Video title")
                XCTAssertEqual(settings["type"] as? String, "private")
                XCTAssertEqual(settings["selfDeclaredMadeForKids"] as? String, "no")
            case .tiktok:
                XCTAssertNil(settings["title"])
                XCTAssertEqual(settings["content_posting_method"] as? String, "DIRECT_POST")
                XCTAssertEqual(settings["privacy_level"] as? String, "PUBLIC_TO_EVERYONE")
                XCTAssertEqual(settings["duet"] as? Bool, false)
                XCTAssertEqual(settings["stitch"] as? Bool, true)
                XCTAssertEqual(settings["comment"] as? Bool, true)
                XCTAssertEqual(settings["brand_organic_toggle"] as? Bool, true)
                XCTAssertEqual(settings["disclose"] as? Bool, true)
                XCTAssertEqual(settings["video_made_with_ai"] as? Bool, true)
            }
        }
    }

    func testTikTokRejectsInconsistentDisclosure() throws {
        let settings = TikTokConfiguration(privacy: .selfOnly, allowComments: false, allowDuet: false,
                                           allowStitch: false, brandedContent: true, yourBrand: false,
                                           discloseCommercialContent: true, aiGenerated: false)
        XCTAssertThrowsError(try PublishingWire.post(text: PostText("Caption"),
                                                     destination: destination(.tiktok, id: "tt", configuration: .tiktok(settings)),
                                                     media: receipt(), date: date))
    }

    func testTikTokCreatorsLimitSharedAudienceAndInteractions() async throws {
        let first = """
        {"creator_nickname":"Alex","privacy_level_options":["SELF_ONLY","PUBLIC_TO_EVERYONE"],
         "comment_disabled":false,"duet_disabled":true,"stitch_disabled":false,
         "max_video_post_duration_sec":60,"can_post":true}
        """
        let second = """
        {"creator_nickname":"Alex Studio","privacy_level_options":["SELF_ONLY"],
         "comment_disabled":true,"duet_disabled":false,"stitch_disabled":false,
         "max_video_post_duration_sec":2,"can_post":true}
        """
        let accounts = try ["first", "second"].map { try destination(.tiktok, id: $0).account }
        let transport = PublishingStub([.response(200, first), .response(200, second)])
        let model = ComposerViewModel(accounts: accounts, video: try video())
        model.creatorClient = PublishingClient(configuration: try config(), transport: transport)
        model.form.text = "Match"
        accounts.forEach { model.select($0, selected: true) }
        model.form.tiktokPrivacy = .publicToEveryone
        model.form.tiktokAllowComments = true
        await model.refreshCreators()
        XCTAssertEqual(model.audiences, [.selfOnly])
        XCTAssertNil(model.form.tiktokPrivacy)
        XCTAssertFalse(model.form.tiktokAllowComments)
        XCTAssertFalse(model.duetAvailable)
        XCTAssertTrue(model.stitchAvailable)
        model.form.tiktokPrivacy = .selfOnly
        XCTAssertFalse(model.canPublish)
        XCTAssertEqual(model.validationMessage, ComposerValidationIssue.videoTooLong(provider: .tiktok, maximumSeconds: 2).message)
    }

    func testInboxNeverSendsDirectPostVisibility() throws {
        let account = try destination(.tiktok, id: "tt").account
        var form = ComposerFormState(text: "Inbox", selectedAccountIDs: [account.id])
        form.tiktokInbox = true
        let draft = try form.makeDraft(video: video(), accounts: [account])
        let body = try PublishingWire.post(text: draft.text, destination: draft.destinations[0], media: receipt(), date: date)
        let payload = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
        let posts = try XCTUnwrap(payload["posts"] as? [[String: Any]])
        let settings = try XCTUnwrap(posts.first?["settings"] as? [String: Any])
        XCTAssertEqual(settings["content_posting_method"] as? String, "UPLOAD")
        XCTAssertNil(settings["privacy_level"])
        XCTAssertEqual(settings["comment"] as? Bool, false)
    }

    func testTikTokLiveRequirementsAreValidatedBeforeUpload() async throws {
        let response = """
        {"privacy_level_options":["PUBLIC_TO_EVERYONE"],"comment_disabled":false,
         "duet_disabled":true,"stitch_disabled":false,"max_video_post_duration_sec":60,"can_post":true}
        """
        let transport = PublishingStub([.response(200, response)])
        let client = PublishingClient(configuration: try config(), transport: transport)
        let settings = TikTokConfiguration(
            privacy: .publicToEveryone,
            allowComments: true,
            allowDuet: false,
            allowStitch: true,
            brandedContent: false,
            yourBrand: false,
            discloseCommercialContent: false,
            aiGenerated: false
        )
        let draft = try DraftPost(
            video: video(),
            text: PostText("Caption"),
            destinations: [destination(.tiktok, id: "tt", configuration: .tiktok(settings))]
        )

        try await client.validateProviderRequirements(for: draft)

        let request = try XCTUnwrap(transport.requests.first)
        XCTAssertEqual(request.url?.path, "/api/integrations/function")
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(request.httpBody)) as? [String: Any])
        XCTAssertEqual(body["name"] as? String, "creatorInfo")
        XCTAssertEqual(body["id"] as? String, "tt")
    }

    func testTikTokLiveRequirementsFailClosed() async throws {
        let response = """
        {"privacy_level_options":["SELF_ONLY"],"comment_disabled":true,
         "duet_disabled":true,"stitch_disabled":true,"max_video_post_duration_sec":2,"can_post":true}
        """
        let transport = PublishingStub([.response(200, response)])
        let client = PublishingClient(configuration: try config(), transport: transport)
        let draft = try DraftPost(
            video: video(),
            text: PostText("Caption"),
            destinations: [destination(.tiktok, id: "tt")]
        )

        do {
            try await client.validateProviderRequirements(for: draft)
            XCTFail("Expected live TikTok validation to fail")
        } catch let error as PublishingError {
            XCTAssertEqual(error, .invalidProviderSettings)
        }
    }

    func testMultipartFileHasExactFramingAndBytes() throws {
        let source = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        try Data([0, 1, 2, 255]).write(to: source)
        defer { try? FileManager.default.removeItem(at: source) }
        let multipart = try MultipartMedia.create(file: video(file: source).files[0], boundary: "TEST-BOUNDARY")
        defer { multipart.remove() }
        var expected = Data("--TEST-BOUNDARY\r\nContent-Disposition: form-data; name=\"file\"; filename=\"video.mp4\"\r\nContent-Type: video/mp4\r\n\r\n".utf8)
        expected.append(Data([0, 1, 2, 255]))
        expected.append(Data("\r\n--TEST-BOUNDARY--\r\n".utf8))
        XCTAssertEqual(try Data(contentsOf: multipart.fileURL), expected)
        XCTAssertEqual(multipart.byteCount, Int64(expected.count))
        XCTAssertThrowsError(try MultipartMedia.create(file: video(file: source, count: 2).files[0]))
        XCTAssertThrowsError(try MultipartMedia.create(file: video(file: source).files[0], boundary: "bad\r\nheader"))
    }

    func testUploadIsFileBackedReusesReceiptAndRemovesMultipart() async throws {
        let source = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        try Data([0, 1, 2, 3]).write(to: source)
        defer { try? FileManager.default.removeItem(at: source) }
        let transport = PublishingStub([.response(201, "{\"id\":\"media\",\"path\":\"https://cdn.example/video.mp4\"}")])
        let client = PublishingClient(configuration: try config(), transport: transport)
        let first = try await client.upload(video: video(file: source))
        let second = try await client.upload(video: video(file: source))
        XCTAssertEqual(first, second)
        XCTAssertEqual(transport.requests.count, 1)
        XCTAssertTrue(transport.uploadFileExisted)
        XCTAssertNil(transport.requests.first?.httpBody)
        XCTAssertFalse(FileManager.default.fileExists(atPath: try XCTUnwrap(transport.uploadFile).path))
    }

    func testCarouselUploadsOnceAndRespectsEditedOrderOnAllPlatforms() async throws {
        let urls = (0..<2).map { _ in FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg") }
        defer { urls.forEach { try? FileManager.default.removeItem(at: $0) } }
        for (offset, url) in urls.enumerated() {
            try Data([UInt8(offset), 0, 2, 3]).write(to: url)
        }
        let photos = try LocalMedia(id: VideoID("album"), photos: urls.map {
            LocalMedia.File(url: $0, byteCount: 4, width: 100, height: 125)
        })
        let transport = PublishingStub([
            .response(201, #"{"id":"first","path":"/one.jpg"}"#),
            .response(201, #"{"id":"second","path":"/two.jpeg"}"#),
            .response(200, #"{"privacy_level_options":["PUBLIC_TO_EVERYONE"],"can_post":true,"comment_disabled":false}"#),
            .response(201, #"[{"postId":"p1","integration":"ig"},{"postId":"p2","integration":"tt"}]"#)
        ])
        let client = PublishingClient(configuration: try config(), transport: transport)
        var progress: [Double] = []
        let initial = try await client.upload(video: photos) { progress.append($0) }
        XCTAssertEqual(progress, [0.25, 0.5, 0.75, 1])
        XCTAssertTrue(transport.uploadHeaders.allSatisfy { $0.contains("Content-Type: image/jpeg") && $0.contains("photo.jpg") })

        let reordered = try photos.replacingPhotoURLs(urls.reversed())
        let draft = try DraftPost(video: reordered, text: PostText("Morning"), destinations: [
            destination(.instagram, id: "ig"), destination(.tiktok, id: "tt")
        ])
        try await client.validateProviderRequirements(for: draft)
        let stale = try await client.publish(draft: draft, media: initial)
        guard case .failed = stale[try AccountID("ig")] else { return XCTFail("Stale cover should be rejected") }
        let updated = try await client.upload(video: reordered)
        let result = try await client.publish(draft: draft, media: updated)
        XCTAssertEqual(result[try AccountID("tt")], .accepted(try PostID("p2")))
        XCTAssertEqual(transport.uploadHeaders.count, 2)
        let data = try XCTUnwrap(transport.requests.last?.httpBody)
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        let posts = try XCTUnwrap(body["posts"] as? [[String: Any]])
        XCTAssertEqual(posts.count, 2)
        for post in posts {
            let value = try XCTUnwrap((post["value"] as? [[String: Any]])?.first)
            let images = try XCTUnwrap(value["image"] as? [[String: String]])
            XCTAssertEqual(images.compactMap { $0["id"] }, ["second", "first"])
        }
        let settings = try XCTUnwrap(posts[1]["settings"] as? [String: Any])
        XCTAssertEqual(settings["stitch"] as? Bool, false)
        XCTAssertEqual(settings["duet"] as? Bool, false)

        let single = try photos.replacingPhotoURLs([urls[1]])
        let singleUpload = try await client.upload(video: single)
        XCTAssertEqual(singleUpload.files.map(\.id), ["second"])
        XCTAssertThrowsError(try PublishingWire.receipt(Data(#"{"id":"bad","path":"/video.mp4"}"#.utf8),
                                                       isPhoto: true, configuration: config()))
    }

    func testPaidBatchRequiresSubscriptionAndCanBeResubmittedWithoutChanges() async throws {
        let transport = PublishingStub([.response(402, "{}"), .response(201, #"[{"postId":"p","integration":"ig"}]"#)])
        let client = PublishingClient(configuration: try config(), transport: transport)
        let draft = try DraftPost(video: video(), text: PostText("Another post"), destinations: [destination(.instagram, id: "ig")])
        do {
            _ = try await client.publish(draft: draft, media: receipt())
            XCTFail("Expected a subscription prompt")
        } catch PublishingError.subscriptionRequired {}
        let result = try await client.publish(draft: draft, media: receipt())
        XCTAssertEqual(result[try AccountID("ig")], .accepted(try PostID("p")))
        XCTAssertEqual(transport.requests.first?.value(forHTTPHeaderField: "Idempotency-Key"),
                       transport.requests.last?.value(forHTTPHeaderField: "Idempotency-Key"))
    }

    func testBatchAcceptanceKeepsThreeDestinationsTogether() async throws {
        let transport = PublishingStub([
            .response(201, "[{\"postId\":\"p-ig\",\"integration\":\"ig\"},{\"postId\":\"p-tt\",\"integration\":\"tt\"},{\"postId\":\"p-yt\",\"integration\":\"yt\"}]")
        ])
        let client = PublishingClient(configuration: try config(), transport: transport, now: { self.date })
        let draft = try DraftPost(video: video(), text: PostText("Caption"), destinations: [
            destination(.instagram, id: "ig"), destination(.tiktok, id: "tt"), destination(.youtube, id: "yt")
        ])
        let result = try await client.publish(draft: draft, media: receipt())
        XCTAssertEqual(result[try AccountID("ig")], .accepted(try PostID("p-ig")))
        XCTAssertEqual(result[try AccountID("tt")], .accepted(try PostID("p-tt")))
        XCTAssertEqual(result[try AccountID("yt")], .accepted(try PostID("p-yt")))
        XCTAssertEqual(transport.requests.count, 1)
        let request = try XCTUnwrap(transport.requests.first)
        XCTAssertEqual(request.url?.path, "/api/post0/video-batches")
        XCTAssertNotNil(request.value(forHTTPHeaderField: "Idempotency-Key"))
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(request.httpBody)) as? [String: Any])
        XCTAssertEqual((body["posts"] as? [[String: Any]])?.count, 3)
    }

    func testScheduledBatchUsesOneRequestAndStableRetryKey() async throws {
        let response = "[{\"postId\":\"p-ig\",\"integration\":\"ig\"}]"
        let transport = PublishingStub([.response(201, response), .response(201, response)])
        let client = PublishingClient(configuration: try config(), transport: transport, now: { self.date })
        let draft = try DraftPost(video: video(), text: PostText("Caption"),
                                  destinations: [destination(.instagram, id: "ig")],
                                  scheduledFor: Date().addingTimeInterval(7_200))

        _ = try await client.publish(draft: draft, media: receipt())
        _ = try await client.publish(draft: draft, media: receipt())

        XCTAssertEqual(transport.requests.count, 2)
        let first = try XCTUnwrap(transport.requests.first)
        XCTAssertEqual(first.url?.path, "/api/post0/video-batches")
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(first.httpBody)) as? [String: Any])
        XCTAssertEqual(body["type"] as? String, "schedule")
        XCTAssertEqual(first.value(forHTTPHeaderField: "Idempotency-Key"),
                       transport.requests.last?.value(forHTTPHeaderField: "Idempotency-Key"))
    }

    func testCancelledUploadRemovesItsTemporaryBody() async throws {
        let source = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        try Data([0, 1, 2, 3]).write(to: source)
        defer { try? FileManager.default.removeItem(at: source) }
        let transport = PublishingStub([.cancelled])
        let client = PublishingClient(configuration: try config(), transport: transport)
        do { _ = try await client.upload(video: video(file: source)); XCTFail("Expected cancellation") }
        catch is CancellationError {}
        catch { XCTFail("Expected cancellation category") }
        XCTAssertFalse(FileManager.default.fileExists(atPath: try XCTUnwrap(transport.uploadFile).path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: source.path))
    }

    func testCancellationAfterSubmissionIsUnknown() async throws {
        let client = PublishingClient(configuration: try config(), transport: PublishingStub([.cancelled]))
        let draft = try DraftPost(video: video(), text: PostText("Caption"), destinations: [destination(.instagram, id: "ig")])
        let result = try await client.publish(draft: draft, media: receipt())
        XCTAssertEqual(result[try AccountID("ig")], .outcomeUnknown(postID: nil))
    }

    func testMalformedSuccessAndServerFailureAreUnknown() async throws {
        for response in [PublishingStub.Reply.response(201, "[]"), .response(500, "{}"),
                         .response(201, "[{\"postId\":\"p\",\"integration\":\"foreign\"}]")] {
            let client = PublishingClient(configuration: try config(), transport: PublishingStub([response]))
            let draft = try DraftPost(video: video(), text: PostText("Caption"), destinations: [destination(.instagram, id: "ig")])
            let result = try await client.publish(draft: draft, media: receipt())
            XCTAssertEqual(result[try AccountID("ig")], .outcomeUnknown(postID: nil))
        }
    }

    func testCalendarProjectionSanitizesFailuresAndRejectsWrongAccount() throws {
        let account = try AccountID("ig")
        let post = try PostID("p")
        let data = Data("{\"p\":[{\"i\":\"p\",\"s\":\"ERROR\",\"n\":{\"i\":\"ig\",\"pi\":\"instagram\"},\"error\":\"secret\",\"u\":\"javascript:bad\"}]}".utf8)
        let result = try PublishingWire.statuses(data, expected: [account: post], providers: [account: .instagram])
        XCTAssertEqual(result[account], .failed(postID: post, reason: "The platform could not publish this post. Review it in Post0.", recovery: .inspectStatus))
        for row in ["{\"i\":\"p\",\"s\":\"PUBLISHED\",\"n\":{\"i\":\"other\",\"pi\":\"instagram\"}}",
                    "{\"i\":\"p\",\"s\":\"PUBLISHED\",\"n\":{\"i\":\"ig\",\"pi\":\"youtube\"}}",
                    "{\"i\":\"p\",\"s\":\"FUTURE\",\"n\":{\"i\":\"ig\",\"pi\":\"instagram\"}}"] {
            XCTAssertThrowsError(try PublishingWire.statuses(Data("{\"p\":[\(row)]}".utf8), expected: [account: post], providers: [account: .instagram]))
        }
    }

    func testStatusUsesDateBoundedCalendarAndPreservesMissingAsUnresolved() async throws {
        let transport = PublishingStub([
            .response(200, "{\"integrations\":[{\"id\":\"ig\",\"identifier\":\"instagram\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}]}"),
            .response(200, "{\"p\":[]}")
        ])
        let client = PublishingClient(configuration: try config(), transport: transport)
        _ = try await client.accounts()
        let statuses = try await client.statuses(for: [AccountID("ig"): PostID("p")], around: date)
        XCTAssertTrue(statuses.isEmpty)
        let url = try XCTUnwrap(transport.requests.last?.url)
        XCTAssertEqual(url.path, "/api/posts")
        let query = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems)
        XCTAssertEqual(Set(query.map(\.name)), ["startDate", "endDate"])
    }

    func testHistoryMapsStatesUnknownPlatformsAndSafePreviews() throws {
        let window = try PublicationWindow(start: date.addingTimeInterval(-10_000), end: date.addingTimeInterval(10_000))
        let format = ISO8601DateFormatter()
        let longEmoji = String(repeating: "👩🏽‍💻", count: 170)
        let body = """
        {"p":[
          {"i":"scheduled","c":"<b>Hello</b> &amp; welcome\\n\(longEmoji)","d":"\(format.string(from: date.addingTimeInterval(60)))","s":"QUEUE","n":{"i":"mastodon-account","pi":"mastodon","n":"<i>Studio</i>","p":"javascript:bad"}},
          {"i":"processing","cm":"POST0","c":"Due now","d":"\(format.string(from: date))","s":"QUEUE","n":{"i":"ig","pi":"instagram-standalone","n":"Instagram"}},
          {"i":"published","c":"<script>private()</script>Safe\u{202E} title","d":"\(format.string(from: date.addingTimeInterval(-60)))","s":"PUBLISHED","n":{"i":"yt","pi":"youtube","n":"YouTube"}},
          {"i":"failed","c":"Failed","d":"\(format.string(from: date.addingTimeInterval(-120)))","s":"ERROR","n":{"i":"tt","pi":"tiktok","n":"TikTok"}},
          {"i":"future-state","c":"Still visible","d":"\(format.string(from: date.addingTimeInterval(-180)))","s":"NEW_STATE","n":{"i":"other","pi":"future-network","n":"Other"}},
          {"i":"draft","c":"Hidden","d":"\(format.string(from: date))","s":"DRAFT","n":{"i":"ig","pi":"instagram","n":"Instagram"}}
        ]}
        """

        let snapshot = try PublishingWire.history(Data(body.utf8), window: window, observedAt: date, configuration: config())

        XCTAssertEqual(snapshot.rows.map(\.id.rawValue), ["scheduled", "processing", "published", "failed", "future-state"])
        XCTAssertEqual(snapshot.rows[0].status, .pending(scheduledFor: date.addingTimeInterval(60)))
        XCTAssertFalse(snapshot.rows[0].isNativeSchedule)
        XCTAssertTrue(snapshot.rows[1].isNativeSchedule)
        XCTAssertEqual(snapshot.rows[1].status, .processing)
        XCTAssertEqual(snapshot.rows[2].status, .published)
        XCTAssertEqual(snapshot.rows[3].status, .failed)
        XCTAssertEqual(snapshot.rows[4].status, .unknown(.unrecognizedState))
        XCTAssertEqual(snapshot.rows[0].channel.platform, .other(label: "mastodon"))
        XCTAssertNil(snapshot.rows[0].channel.picture)
        XCTAssertFalse(snapshot.rows[2].preview.contains("private"))
        XCTAssertFalse(snapshot.rows[2].preview.contains("\u{202E}"))
        XCTAssertEqual(snapshot.rows[0].preview.count, 160)
    }

    func testHistoryPreservesValidRowsAndCountsMalformedSiblings() throws {
        let window = try PublicationWindow(start: date.addingTimeInterval(-1_000), end: date.addingTimeInterval(1_000))
        let published = ISO8601DateFormatter().string(from: date)
        let data = Data("""
        {"p":[
          {"i":"good","c":"Visible","d":"\(published)","s":"PUBLISHED","n":{"i":"ig","pi":"instagram","n":"A"}},
          {"i":"missing-date","c":"Bad","s":"PUBLISHED","n":{"i":"ig","pi":"instagram","n":"A"}},
          42
        ]}
        """.utf8)

        let snapshot = try PublishingWire.history(data, window: window, observedAt: date, configuration: config())
        XCTAssertEqual(snapshot.rows.map(\.id.rawValue), ["good"])
        XCTAssertEqual(snapshot.omittedInvalidRowCount, 2)
        XCTAssertThrowsError(try PublishingWire.history(Data("{\"p\":[42]}".utf8), window: window, observedAt: date, configuration: config()))
    }

    func testHistoryKeepsTheBatchAndFallsBackToTheGroup() throws {
        let window = try PublicationWindow(start: date.addingTimeInterval(-1_000), end: date.addingTimeInterval(1_000))
        let published = ISO8601DateFormatter().string(from: date)
        let data = Data("""
        {"p":[
          {"i":"web","c":"A","d":"\(published)","s":"QUEUE","g":"g1","b":"batch","n":{"i":"ig","pi":"instagram","n":"A"}},
          {"i":"phone","c":"B","d":"\(published)","s":"QUEUE","g":"g2","n":{"i":"tt","pi":"tiktok","n":"B"}},
          {"i":"old","c":"C","d":"\(published)","s":"QUEUE","n":{"i":"yt","pi":"youtube","n":"C"}}
        ]}
        """.utf8)

        let rows = try PublishingWire.history(data, window: window, observedAt: date, configuration: config()).rows
        XCTAssertEqual(Dictionary(uniqueKeysWithValues: rows.map { ($0.id.rawValue, $0.batch) }), ["web": "batch", "phone": "g2", "old": nil])
    }

    func testHistoryChoosesConservativeRecurringRepresentativeAndRejectsConflicts() throws {
        let window = try PublicationWindow(start: date.addingTimeInterval(-1_000), end: date.addingTimeInterval(1_000))
        let format = ISO8601DateFormatter()
        func row(_ id: String, account: String, offset: TimeInterval, recurring: Bool = false) -> String {
            "{\"i\":\"\(id)\",\"c\":\"Post\",\"d\":\"\(format.string(from: date.addingTimeInterval(offset)))\",\"s\":\"PUBLISHED\",\"n\":{\"i\":\"\(account)\",\"pi\":\"instagram\",\"n\":\"A\"}\(recurring ? ",\"iv\":7" : "")}"
        }
        let data = Data("{\"p\":[\(row("recurring", account: "ig", offset: -100, recurring: true)),\(row("recurring", account: "ig", offset: 100, recurring: true)),\(row("conflict", account: "ig", offset: -200)),\(row("conflict", account: "other", offset: -200)),\(row("valid", account: "ig", offset: -300))]}".utf8)

        let snapshot = try PublishingWire.history(data, window: window, observedAt: date, configuration: config())

        let recurring = try XCTUnwrap(snapshot.rows.first(where: { $0.id.rawValue == "recurring" }))
        XCTAssertEqual(recurring.publishTime, date.addingTimeInterval(-100))
        XCTAssertEqual(recurring.status, .unknown(.recurringProjection))
        XCTAssertTrue(recurring.isRecurring)
        XCTAssertNil(snapshot.rows.first(where: { $0.id.rawValue == "conflict" }))
        XCTAssertEqual(snapshot.omittedInvalidRowCount, 2)
    }

    func testHistoryOrderingIsStableAcrossResponseOrder() throws {
        let window = try PublicationWindow(start: date.addingTimeInterval(-1_000), end: date.addingTimeInterval(1_000))
        let timestamp = ISO8601DateFormatter().string(from: date)
        let a = "{\"i\":\"a\",\"c\":\"A\",\"d\":\"\(timestamp)\",\"s\":\"PUBLISHED\",\"n\":{\"i\":\"ig-a\",\"pi\":\"instagram\",\"n\":\"A\"}}"
        let b = "{\"i\":\"b\",\"c\":\"B\",\"d\":\"\(timestamp)\",\"s\":\"PUBLISHED\",\"n\":{\"i\":\"ig-b\",\"pi\":\"instagram\",\"n\":\"B\"}}"
        let first = try PublishingWire.history(Data("{\"p\":[\(b),\(a)]}".utf8), window: window, observedAt: date, configuration: config())
        let second = try PublishingWire.history(Data("{\"p\":[\(a),\(b)]}".utf8), window: window, observedAt: date, configuration: config())
        XCTAssertEqual(first.rows, second.rows)
        XCTAssertEqual(first.rows.map(\.id.rawValue), ["a", "b"])
    }

    func testHistoryUsesOnlyBoundedPostsProjection() async throws {
        let transport = PublishingStub([.response(200, "{\"p\":[]}")])
        let client = PublishingClient(configuration: try config(), transport: transport, now: { self.date })
        let window = PublicationWindow.recent(around: date)

        let snapshot = try await client.history(in: window)

        XCTAssertTrue(snapshot.rows.isEmpty)
        let request = try XCTUnwrap(transport.requests.first)
        XCTAssertEqual(request.url?.path, "/api/posts")
        XCTAssertEqual(Set(URLComponents(url: try XCTUnwrap(request.url), resolvingAgainstBaseURL: false)?.queryItems?.map(\.name) ?? []), ["startDate", "endDate"])
    }
}

@MainActor
private final class PublishingStub: PublishingTransport {
    enum Reply { case response(Int, String), failure, cancelled }
    var replies: [Reply]
    var requests: [URLRequest] = []
    var uploadHeaders: [String] = []
    var uploadFile: URL?
    var uploadFileExisted = false
    init(_ replies: [Reply]) { self.replies = replies }
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        requests.append(request)
        guard !replies.isEmpty else { throw URLError(.badServerResponse) }
        switch replies.removeFirst() {
        case .failure: throw URLError(.networkConnectionLost)
        case .cancelled: throw CancellationError()
        case .response(let status, let body):
            return (Data(body.utf8), HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
        }
    }
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse) {
        uploadHeaders.append(String(decoding: try Data(contentsOf: file).prefix(250), as: UTF8.self))
        uploadFile = file
        uploadFileExisted = FileManager.default.fileExists(atPath: file.path)
        progress(0.5)
        return try await send(request)
    }
}

extension PublishingTests {
    func testSharedCarouselDraftRoundTripsChannelsOrderAndVersion() async throws {
        let version = String(repeating: "a", count: 64)
        let response = """
        {"id":"web-id","version":"\(version)","updatedAt":"2026-12-12T08:00:00.000Z",
         "text":"Warm up","editable":true,"media":[{"id":"a","path":"/uploads/1.jpg","thumbnail":null},
         {"id":"b","path":"/uploads/2.jpg"}],"destinations":[
         {"integrationId":"ig","provider":"instagram-standalone","settings":{"post_type":"post"}},
         {"integrationId":"tt","provider":"tiktok","settings":{"content_posting_method":"DIRECT_POST",
         "privacy_level":"PUBLIC_TO_EVERYONE","comment":true,"duet":false,"stitch":false,"video_made_with_ai":true}}]}
        """
        let transport = PublishingStub([
            .response(200, "{\"drafts\":[\(response)]}"), .response(200, response),
            .response(200, "{\"id\":\"web-id\"}")
        ])
        let client = DraftClient(configuration: try config(), transport: transport)
        let drafts = try await client.list()
        let draft = try XCTUnwrap(drafts.first)
        let summary = draft.summary(configuration: try config())
        XCTAssertEqual(summary.syncStatus, .synced)
        XCTAssertEqual(summary.previewURL?.absoluteString, "https://post0.example/uploads/1.jpg")
        XCTAssertEqual(summary.photoCount, 2)
        let form = try draft.form()
        XCTAssertEqual(form.tiktokPrivacy, .publicToEveryone)
        XCTAssertTrue(form.tiktokAIGenerated)
        let payload = try SharedDraft.Write(id: UUID(), base: draft.reference, form: form,
                                            files: draft.media.map { UploadedFile(id: $0.id, path: $0.path) },
                                            accounts: [destination(.instagram, id: "ig").account, destination(.tiktok, id: "tt").account])
        let saved = try await client.save(payload)
        let request = transport.requests[1]
        XCTAssertEqual(request.httpMethod, "PUT")
        XCTAssertEqual(request.url?.path, "/api/posts/drafts")
        let data = try XCTUnwrap(request.httpBody)
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(body["id"] as? String, draft.id)
        XCTAssertEqual(body["version"] as? String, version)
        let media = try XCTUnwrap(body["media"] as? [[String: String]])
        XCTAssertEqual(media.compactMap { $0["id"] }, ["a", "b"])
        let channels = try XCTUnwrap(body["destinations"] as? [[String: Any]])
        XCTAssertEqual(channels.compactMap { $0["provider"] as? String }, ["instagram-standalone", "tiktok"])
        try await client.delete(saved.reference)
        XCTAssertEqual(transport.requests.last?.httpMethod, "DELETE")
        XCTAssertEqual(transport.requests.last?.url?.query, "version=\(version)")
    }

    func testSharedDraftAndScheduleKeepEveryChannel() throws {
        let channels = try Provider.allCases.map { try destination($0, id: $0.rawValue) }
        var form = ComposerFormState(text: "My caption")
        form.pinterestBoards = ["pinterest": "123"]
        form.selectedAccountIDs = Set(channels.map(\.account.id))
        let write = try SharedDraft.Write(id: UUID(), base: nil, form: form, files: receipt().files,
                                          accounts: channels.map(\.account))
        var data = try XCTUnwrap(JSONSerialization.jsonObject(with: JSONEncoder().encode(write)) as? [String: Any])
        data["version"] = "version"
        data["updatedAt"] = "2026-12-12T08:00:00.000Z"
        data["editable"] = true
        let saved = try JSONDecoder().decode(SharedDraft.self, from: JSONSerialization.data(withJSONObject: data))
        XCTAssertEqual(try saved.form().pinterestBoards, form.pinterestBoards)
        XCTAssertEqual(try saved.form().selectedAccountIDs, form.selectedAccountIDs)
        let batch = try PublishingWire.batch(text: PostText(form.text), destinations: channels, media: receipt(),
                                             date: date, scheduled: true, sourceDraft: saved.reference)
        let payload = try XCTUnwrap(JSONSerialization.jsonObject(with: batch) as? [String: Any])
        XCTAssertEqual(payload["type"] as? String, "schedule")
        let posts = try XCTUnwrap(payload["posts"] as? [[String: Any]])
        XCTAssertEqual(posts.count, 8)
        XCTAssertEqual(posts.compactMap { ($0["integration"] as? [String: String])?["id"] },
                       saved.destinations.map(\.integrationId))
    }

    func testStaleDraftCannotBeSilentlyConvertedToANewPublication() async throws {
        let reference = DraftReference(id: "draft-1", version: String(repeating: "b", count: 64))
        let transport = PublishingStub([.response(409, "{}")])
        let client = PublishingClient(configuration: try config(), transport: transport)
        let draft = try DraftPost(video: video(), text: PostText("Caption"), destinations: [destination(.instagram, id: "ig")])
        do {
            _ = try await client.publish(draft: draft, media: receipt(), sourceDraft: reference)
            XCTFail("A stale publication must be rejected.")
        } catch DraftSyncError.stale {}
        XCTAssertEqual(transport.requests.count, 1)
        let data = try XCTUnwrap(transport.requests.first?.httpBody)
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(body["sourceDraft"] as? [String: String], ["id": reference.id, "version": reference.version])
    }

    func testWebSchedulingRequiresExplicitServerPermissionAndNeverAllowsRepeats() throws {
        let future = Date().addingTimeInterval(3600)
        let stamp = ISO8601DateFormatter().string(from: future)
        func canEdit(_ method: String, _ extra: String) throws -> Bool {
            let data = Data("""
            {"p":[{"i":"post","cm":"\(method)","d":"\(stamp)","s":"QUEUE","n":{"i":"ig","pi":"instagram-standalone"}\(extra)}]}
            """.utf8)
            let snapshot = try PublishingWire.history(data, window: .recent(around: future), observedAt: Date(), configuration: config())
            return try XCTUnwrap(snapshot.rows.first).canManageSchedule
        }
        XCTAssertTrue(try canEdit("POST0", ""))
        XCTAssertFalse(try canEdit("WEB", ""))
        XCTAssertTrue(try canEdit("WEB", #","canEditSchedule":true"#))
        XCTAssertFalse(try canEdit("POST0", #","canEditSchedule":false"#))
        XCTAssertFalse(try canEdit("WEB", #","canEditSchedule":true,"iv":2"#))
    }

    func testWebOnlyDraftNeverDropsRichSettingsOrMetadata() throws {
        for (provider, settings, attachment) in [
            ("youtube", #"{"tags":["tennis"]}"#, "[]"),
            ("instagram-standalone", #"{"post_type":"story"}"#, "[]"),
            ("x", #"{"who_can_reply_post":"mentionedUsers"}"#, "[]"),
            ("tiktok", #"{"content_posting_method":"UPLOAD_ONLY"}"#, "[]"),
            ("threads", "{}", #"[{"id":"a","path":"1.jpg","alt":"Day one"}]"#),
            ("facebook", "{}", #"[{"id":"b","path":"2.jpg","crop":{"width":25}}]"#)
        ] {
            let data = Data("""
            {"id":"draft","version":"v","text":"Text","media":\(attachment),"editable":true,
             "updatedAt":"2026-12-12T08:00:00.000Z","destinations":[
               {"integrationId":"account","provider":"\(provider)","settings":\(settings)}]}
            """.utf8)
            let draft = try JSONDecoder().decode(SharedDraft.self, from: data)
            XCTAssertEqual(draft.summary(configuration: try config()).syncStatus, .webOnly)
            XCTAssertThrowsError(try draft.form())
        }
    }

    func testWebOnlyDraftAppearsWithoutStrippingSettings() throws {
        let data = Data("""
        {"id":"x","version":"v","text":"Thread","media":[],"editable":false,
        "updatedAt":"2026-12-12T08:00:00.000Z","destinations":[{"integrationId":"threads","provider":"threads","settings":{}}]}
        """.utf8)
        let draft = try JSONDecoder().decode(SharedDraft.self, from: data)
        XCTAssertEqual(draft.summary(configuration: try config()).syncStatus, .webOnly)
        XCTAssertThrowsError(try draft.form())
    }

    func testCalendarUsesOnlySafeThumbnailURLs() throws {
        let body = Data("""
        {"p":[{"i":"1","c":"test","s":"QUEUE","d":"2027-01-15T08:00:00Z","n":{"i":"ig","pi":"instagram-standalone"},
           "mediaPath":"https://cdn.example/clip.mp4","thumbnailPath":"file:///private/secret.jpg","mediaCount":1}]}
        """.utf8)
        let snapshot = try PublishingWire.history(body, window: .recent(around: date), observedAt: date, configuration: config())
        let row = try XCTUnwrap(snapshot.rows.first)
        XCTAssertEqual(row.previewURL?.absoluteString, "https://cdn.example/clip.mp4")
        XCTAssertTrue(row.hasVideo)
        XCTAssertEqual(row.mediaCount, 1)
    }
}
