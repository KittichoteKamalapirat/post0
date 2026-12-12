import XCTest
@testable import Post0

@MainActor
final class PublishingTests: XCTestCase {
    private let date = Date(timeIntervalSince1970: 1_800_000_000)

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
        case .instagram: settings = .instagram(.init())
        case .youtube: settings = .youtube(.init(title: try YouTubeTitle("Video title"), visibility: .private, madeForKids: false))
        case .tiktok: settings = .tiktok(.init(privacy: .publicToEveryone, allowComments: true, allowDuet: false,
                                              allowStitch: true, brandedContent: false, yourBrand: true,
                                              discloseCommercialContent: true, aiGenerated: true))
        case .facebook: settings = .facebook(.init(title: "Morning bake"))
        case .threads: settings = .threads
        case .linkedin: settings = .linkedin
        case .x: settings = .x(.init(whoCanReply: .following))
        case .pinterest: settings = .pinterest(.init(board: try PinterestBoard(id: "1001", name: "Recipes"), title: nil))
        }
        return try Destination(account: ConnectedAccount(id: AccountID(id), provider: provider,
                                                         displayName: "Test account", availability: .ready),
                               configuration: configuration ?? settings)
    }

    private func receipt() throws -> UploadedMedia {
        UploadedMedia(videoID: try VideoID("video"), id: "media", path: "https://cdn.example/video.mp4")
    }

    func testAccountProjectionRecognizesInstagramAliasAndReadiness() throws {
        let data = Data("""
        {"integrations":[
          {"id":"ig","identifier":"instagram-standalone","name":"Instagram","disabled":false,"inBetweenSteps":false,"refreshNeeded":false,"token":"ignored"},
          {"id":"yt","identifier":"youtube","name":"YouTube","disabled":false,"inBetweenSteps":false,"refreshNeeded":true},
          {"id":"tt","identifier":"tiktok","name":"TikTok","disabled":true,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"rd","identifier":"reddit","name":"Other","disabled":false,"inBetweenSteps":false,"refreshNeeded":false}
        ]}
        """.utf8)
        let accounts = try PublishingWire.accounts(data, configuration: config())
        XCTAssertEqual(accounts.count, 3)
        XCTAssertEqual(accounts[0].provider, .instagram)
        XCTAssertEqual(accounts[0].availability, .ready)
        XCTAssertEqual(accounts[1].availability, .reconnectRequired)
        XCTAssertNotEqual(accounts[2].availability, .ready)
    }

    func testSignedInUserRequiresSafeUserAndOrganizationIdentifiers() async throws {
        let transport = PublishingStub([.response(200, "{\"id\":\"user-1\",\"orgId\":\"org-1\",\"email\":\"private@example.com\"}")])
        let client = PublishingClient(configuration: try config(), transport: transport)

        let user = try await client.signedInUser()
        XCTAssertEqual(user.scope, "user-1|org-1")
        XCTAssertEqual(user.email, "private@example.com")
        XCTAssertEqual(user.name, "")
        XCTAssertEqual(transport.requests.first?.url?.path, "/api/user/self")

        for body in ["{}", "{\"id\":\" bad \",\"orgId\":\"org\"}"] {
            let invalid = PublishingClient(configuration: try config(), transport: PublishingStub([.response(200, body)]))
            do {
                _ = try await invalid.signedInUser()
                XCTFail("Expected invalid identity scope")
            } catch let error as PublishingError {
                XCTAssertEqual(error, .invalidResponse)
            }
        }
    }

    func testMalformedAndDuplicateAccountIdentifiersFailClosed() throws {
        for value in ["", " bad "] {
            let data = Data("{\"integrations\":[{\"id\":\"\(value)\",\"identifier\":\"youtube\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}]}".utf8)
            XCTAssertThrowsError(try PublishingWire.accounts(data, configuration: config()))
        }
        let item = "{\"id\":\"same\",\"identifier\":\"youtube\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}"
        XCTAssertThrowsError(try PublishingWire.accounts(Data("{\"integrations\":[\(item),\(item)]}".utf8), configuration: config()))
    }

    func testUploadReceiptRequiresIdentifierAndSafeMP4Path() throws {
        let valid = try PublishingWire.receipt(Data("{\"id\":\"m\",\"path\":\"https://cdn.example/file.mp4\"}".utf8), video: VideoID("v"), configuration: config())
        XCTAssertEqual(valid.id, "m")
        for path in ["file:///tmp/file.mp4", "javascript:video.mp4", "https:/video.mp4", "https://user:pass@example.com/a.mp4", "https://example.com/file.jpg", "//evil.example/file.mp4"] {
            let data = try JSONSerialization.data(withJSONObject: ["id": "m", "path": path])
            XCTAssertThrowsError(try PublishingWire.receipt(data, video: VideoID("v"), configuration: config()))
        }
    }

    func testInstagramOptionsAndFirstCommentAreSent() throws {
        let instagram = try destination(.instagram, id: "ig",
                                        configuration: .instagram(.init(trialReel: true, collaborators: ["studio"])))
        let body = try PublishingWire.post(text: PostText("Caption"), destination: instagram, media: receipt(),
                                           date: date, firstComment: PostText("Recipe in bio"))
        let root = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
        let post = try XCTUnwrap((root["posts"] as? [[String: Any]])?.first)
        let settings = try XCTUnwrap(post["settings"] as? [String: Any])
        XCTAssertEqual(settings["post_type"] as? String, "post")
        XCTAssertEqual(settings["is_trial_reel"] as? Bool, true)
        XCTAssertEqual(settings["graduation_strategy"] as? String, "MANUAL")
        XCTAssertEqual(settings["collaborators"] as? [[String: String]], [["label": "studio"]])
        let value = try XCTUnwrap(post["value"] as? [[String: Any]])
        XCTAssertEqual(value.count, 2)
        XCTAssertEqual(value[1]["content"] as? String, "Recipe in bio")
        XCTAssertEqual((value[1]["image"] as? [Any])?.count, 0)
    }

    func testFirstCommentIsLeftOutWherePlatformCannotComment() throws {
        let body = try PublishingWire.post(text: PostText("Caption"), destination: destination(.youtube, id: "yt"),
                                           media: receipt(), date: date, firstComment: PostText("Hello"))
        let root = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
        let post = try XCTUnwrap((root["posts"] as? [[String: Any]])?.first)
        XCTAssertEqual((post["value"] as? [[String: Any]])?.count, 1)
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
            case .instagram: XCTAssertEqual(settings["post_type"] as? String, "post")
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
            case .facebook:
                XCTAssertEqual(settings["post_type"] as? String, "post")
                XCTAssertEqual(settings["title"] as? String, "Morning bake")
            case .threads, .linkedin:
                XCTAssertTrue(settings.isEmpty)
            case .x:
                XCTAssertEqual(settings["post_type"] as? String, "post")
                XCTAssertEqual(settings["who_can_reply_post"] as? String, "following")
            case .pinterest:
                XCTAssertEqual(settings["board"] as? String, "1001")
                XCTAssertNil(settings["title"])
            }
        }
    }

    func testPinterestBoardsDecodeAndRejectInvalidIDs() throws {
        let boards = try PublishingWire.pinterestBoards(Data(#"[{"id":"1001","name":"Recipes"}]"#.utf8))
        XCTAssertEqual(boards.map(\.name), ["Recipes"])
        XCTAssertThrowsError(try PublishingWire.pinterestBoards(Data(#"[{"id":"Recipes","name":"Recipes"}]"#.utf8)))
    }

    func testAccountsMapEveryPost0Platform() throws {
        let identifiers = ["instagram-standalone", "tiktok", "youtube", "facebook", "threads", "linkedin", "x", "pinterest"]
        XCTAssertEqual(identifiers.compactMap(PublishingWire.provider), [.instagram, .tiktok, .youtube, .facebook, .threads, .linkedin, .x, .pinterest])
        XCTAssertNil(PublishingWire.provider("reddit"))
    }

    func testTikTokRejectsInconsistentDisclosure() throws {
        let settings = TikTokConfiguration(privacy: .selfOnly, allowComments: false, allowDuet: false,
                                           allowStitch: false, brandedContent: true, yourBrand: false,
                                           discloseCommercialContent: true, aiGenerated: false)
        XCTAssertThrowsError(try PublishingWire.post(text: PostText("Caption"),
                                                     destination: destination(.tiktok, id: "tt", configuration: .tiktok(settings)),
                                                     media: receipt(), date: date))
    }

    func testTikTokLiveRequirementsAreValidatedBeforeUpload() async throws {
        let response = """
        {"creator_nickname":"Test creator","creator_username":"test.creator","privacy_level_options":["PUBLIC_TO_EVERYONE"],"comment_disabled":false,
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

    func testTikTokCapabilitiesStrictlyDecodeTypedAccountRules() async throws {
        let response = """
        {"creator_nickname":"Test creator","creator_username":"test.creator","privacy_level_options":["SELF_ONLY","PUBLIC_TO_EVERYONE"],"comment_disabled":true,
         "duet_disabled":false,"stitch_disabled":true,"max_video_post_duration_sec":60,"can_post":true}
        """
        let client = PublishingClient(
            configuration: try config(),
            transport: PublishingStub([.response(200, response)])
        )

        let capabilities = try await client.tiktokCapabilities(for: AccountID("tt"))

        XCTAssertEqual(
            capabilities,
            TikTokCapabilities(
            creatorNickname: "Test creator",
            creatorUsername: "test.creator",
                privacyOptions: [.selfOnly, .publicToEveryone],
                commentsAllowed: false,
                duetAllowed: true,
                stitchAllowed: false,
                maximumVideoDurationSeconds: 60
            )
        )
    }

    func testTikTokCapabilitiesRejectMissingOrUnknownFields() async throws {
        let responses = [
            """
            {"creator_nickname":"Test creator","creator_username":"test.creator","privacy_level_options":["SELF_ONLY"],"comment_disabled":false,
             "duet_disabled":false,"stitch_disabled":false,"max_video_post_duration_sec":60}
            """,
            """
            {"creator_nickname":"Test creator","creator_username":"test.creator","privacy_level_options":["UNKNOWN"],"comment_disabled":false,
             "duet_disabled":false,"stitch_disabled":false,"max_video_post_duration_sec":60,"can_post":true}
            """
        ]
        for response in responses {
            let client = PublishingClient(
                configuration: try config(),
                transport: PublishingStub([.response(200, response)])
            )
            do {
                _ = try await client.tiktokCapabilities(for: AccountID("tt"))
                XCTFail("Expected strict TikTok capability decoding to fail")
            } catch let error as PublishingError {
                XCTAssertTrue([.invalidResponse, .invalidProviderSettings].contains(error))
            }
        }
    }

    func testTikTokCapabilitiesIgnoreNewPrivacyValuesWhenKnownOptionsRemain() async throws {
        let response = """
        {"creator_nickname":"Test creator","creator_username":"test.creator","privacy_level_options":["FUTURE_OPTION","SELF_ONLY"],"comment_disabled":false,
         "duet_disabled":false,"stitch_disabled":false,"max_video_post_duration_sec":60,"can_post":true}
        """
        let client = PublishingClient(
            configuration: try config(),
            transport: PublishingStub([.response(200, response)])
        )

        let capabilities = try await client.tiktokCapabilities(for: AccountID("tt"))

        XCTAssertEqual(capabilities.privacyOptions, [.selfOnly])
    }

    func testTikTokPublishingRequirementsEvaluateOneAccount() {
        let capabilities = TikTokCapabilities(
            creatorNickname: "Test creator",
            creatorUsername: "test.creator",
            privacyOptions: [.selfOnly],
            commentsAllowed: false,
            duetAllowed: true,
            stitchAllowed: false,
            maximumVideoDurationSeconds: 4
        )
        let allowed = TikTokConfiguration(
            privacy: .selfOnly,
            allowComments: false,
            allowDuet: true,
            allowStitch: false,
            brandedContent: false,
            yourBrand: false,
            discloseCommercialContent: false,
            aiGenerated: false
        )

        XCTAssertNil(
            TikTokPublishingRequirements.violation(
                settings: allowed,
                capabilities: capabilities,
                videoDurationSeconds: 4
            )
        )
        var forbidden = allowed
        forbidden = TikTokConfiguration(
            privacy: forbidden.privacy,
            allowComments: true,
            allowDuet: forbidden.allowDuet,
            allowStitch: forbidden.allowStitch,
            brandedContent: forbidden.brandedContent,
            yourBrand: forbidden.yourBrand,
            discloseCommercialContent: forbidden.discloseCommercialContent,
            aiGenerated: forbidden.aiGenerated
        )
        XCTAssertEqual(
            TikTokPublishingRequirements.violation(
                settings: forbidden,
                capabilities: capabilities,
                videoDurationSeconds: 4
            ),
            .commentsForbidden
        )
        XCTAssertEqual(
            TikTokPublishingRequirements.violation(
                settings: allowed,
                capabilities: capabilities,
                videoDurationSeconds: 4.1
            ),
            .videoTooLong
        )
    }

    func testTikTokLiveRequirementsFailClosed() async throws {
        let response = """
        {"creator_nickname":"Test creator","creator_username":"test.creator","privacy_level_options":["SELF_ONLY"],"comment_disabled":true,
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
        let multipart = try MultipartVideo.create(video: video(file: source), boundary: "TEST-BOUNDARY")
        defer { multipart.remove() }
        var expected = Data("--TEST-BOUNDARY\r\nContent-Disposition: form-data; name=\"file\"; filename=\"video.mp4\"\r\nContent-Type: video/mp4\r\n\r\n".utf8)
        expected.append(Data([0, 1, 2, 255]))
        expected.append(Data("\r\n--TEST-BOUNDARY--\r\n".utf8))
        XCTAssertEqual(try Data(contentsOf: multipart.fileURL), expected)
        XCTAssertEqual(multipart.byteCount, Int64(expected.count))
        XCTAssertThrowsError(try MultipartVideo.create(video: video(file: source, count: 2)))
        XCTAssertThrowsError(try MultipartVideo.create(video: video(file: source), boundary: "bad\r\nheader"))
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

    func testPartialAcceptancePreservesIDsAndAmbiguousDestinations() async throws {
        let transport = PublishingStub([
            .response(201, "[{\"postId\":\"p-ig\",\"integration\":\"ig\"}]"),
            .failure,
            .response(400, "{\"message\":\"private-provider-details\"}")
        ])
        let client = PublishingClient(configuration: try config(), transport: transport, now: { self.date })
        let draft = try DraftPost(video: video(), text: PostText("Caption"), destinations: [
            destination(.instagram, id: "ig"), destination(.tiktok, id: "tt"), destination(.youtube, id: "yt")
        ])
        let result = await client.publish(draft: draft, media: try receipt())
        XCTAssertEqual(result[try AccountID("ig")], .accepted(try PostID("p-ig")))
        XCTAssertEqual(result[try AccountID("tt")], .outcomeUnknown(postID: nil))
        XCTAssertEqual(result[try AccountID("yt")], .failed(postID: nil, reason: "Post0 did not accept this post.", recovery: .editDraft))
        XCTAssertEqual(transport.requests.count, 3)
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
        let result = await client.publish(draft: draft, media: try receipt())
        XCTAssertEqual(result[try AccountID("ig")], .outcomeUnknown(postID: nil))
    }

    func testMalformedSuccessAndServerFailureAreUnknown() async throws {
        for response in [PublishingStub.Reply.response(201, "[]"), .response(500, "{}"),
                         .response(201, "[{\"postId\":\"p\",\"integration\":\"foreign\"}]")] {
            let client = PublishingClient(configuration: try config(), transport: PublishingStub([response]))
            let draft = try DraftPost(video: video(), text: PostText("Caption"), destinations: [destination(.instagram, id: "ig")])
            let result = await client.publish(draft: draft, media: try receipt())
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

    func testTikTokFailureCodeIsMappedWithoutRawError() throws {
        let account = try AccountID("tt")
        let post = try PostID("p")
        for (code, reason, recovery) in [
            ("tiktok_public_posting_unavailable", "TikTok says this Post0 connection can only post privately. Contact Post0 support.", FailureRecovery.contactSupport),
            ("tiktok_privacy_mismatch", "TikTok rejected the audience for this account. Refresh TikTok settings, choose an available audience, and try again.", .editDraft)
        ] {
            let body = "{\"p\":[{\"i\":\"p\",\"s\":\"ERROR\",\"f\":\"\(code)\",\"n\":{\"i\":\"tt\",\"pi\":\"tiktok\"},\"error\":\"private secret\"}]}"
            let result = try PublishingWire.statuses(Data(body.utf8), expected: [account: post], providers: [account: .tiktok])
            XCTAssertEqual(result[account], .failed(postID: post, reason: reason, recovery: recovery))
        }
    }

    func testHistoryMapsStatesUnknownPlatformsAndSafePreviews() throws {
        let window = try PublicationWindow(start: date.addingTimeInterval(-10_000), end: date.addingTimeInterval(10_000))
        let format = ISO8601DateFormatter()
        let longEmoji = String(repeating: "👩🏽‍💻", count: 170)
        let body = """
        {"p":[
          {"i":"scheduled","c":"<b>Hello</b> &amp; welcome\\n\(longEmoji)","d":"\(format.string(from: date.addingTimeInterval(60)))","s":"QUEUE","n":{"i":"mastodon-account","pi":"mastodon","n":"<i>Studio</i>","p":"javascript:bad"}},
          {"i":"processing","c":"Due now","d":"\(format.string(from: date))","s":"QUEUE","n":{"i":"ig","pi":"instagram-standalone","n":"Instagram"}},
          {"i":"published","c":"<script>private()</script>Safe\u{202E} title","d":"\(format.string(from: date.addingTimeInterval(-60)))","s":"PUBLISHED","n":{"i":"yt","pi":"youtube","n":"YouTube"}},
          {"i":"failed","c":"Failed","d":"\(format.string(from: date.addingTimeInterval(-120)))","s":"ERROR","n":{"i":"tt","pi":"tiktok","n":"TikTok"}},
          {"i":"future-state","c":"Still visible","d":"\(format.string(from: date.addingTimeInterval(-180)))","s":"NEW_STATE","n":{"i":"other","pi":"future-network","n":"Other"}},
          {"i":"draft","c":"Hidden","d":"\(format.string(from: date))","s":"DRAFT","n":{"i":"ig","pi":"instagram","n":"Instagram"}}
        ]}
        """

        let snapshot = try PublishingWire.history(Data(body.utf8), window: window, observedAt: date, configuration: config())

        XCTAssertEqual(snapshot.rows.map(\.id.rawValue), ["scheduled", "processing", "published", "failed", "future-state"])
        XCTAssertEqual(snapshot.rows[0].status, .pending(scheduledFor: date.addingTimeInterval(60)))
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
        uploadFile = file
        uploadFileExisted = FileManager.default.fileExists(atPath: file.path)
        progress(0.5)
        return try await send(request)
    }
}
