import XCTest
@testable import Postiz

@MainActor
final class PublishingTests: XCTestCase {
    private let date = Date(timeIntervalSince1970: 1_800_000_000)

    private func config() throws -> SessionConfiguration {
        try SessionConfiguration(frontendBaseURL: URL(string: "https://postiz.example")!,
                                 apiBaseURL: URL(string: "https://postiz.example/api")!)
    }

    private func video(file: URL = URL(fileURLWithPath: "/tmp/video.mp4"), count: Int64 = 4) throws -> LocalVideo {
        try LocalVideo(id: VideoID("video"), fileURL: file, byteCount: count,
                       durationSeconds: 3, pixelWidth: 1080, pixelHeight: 1920)
    }

    private func destination(_ provider: Provider, id: String, configuration: ProviderConfiguration? = nil) throws -> Destination {
        let settings: ProviderConfiguration
        switch provider {
        case .instagram: settings = .instagram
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
        UploadedMedia(videoID: try VideoID("video"), id: "media", path: "https://cdn.example/video.mp4")
    }

    func testAccountProjectionRecognizesInstagramAliasAndReadiness() throws {
        let data = Data("""
        {"integrations":[
          {"id":"ig","identifier":"instagram-standalone","name":"Instagram","disabled":false,"inBetweenSteps":false,"refreshNeeded":false,"token":"ignored"},
          {"id":"yt","identifier":"youtube","name":"YouTube","disabled":false,"inBetweenSteps":false,"refreshNeeded":true},
          {"id":"tt","identifier":"tiktok","name":"TikTok","disabled":true,"inBetweenSteps":false,"refreshNeeded":false},
          {"id":"x","identifier":"x","name":"Other","disabled":false,"inBetweenSteps":false,"refreshNeeded":false}
        ]}
        """.utf8)
        let accounts = try PublishingWire.accounts(data)
        XCTAssertEqual(accounts.count, 3)
        XCTAssertEqual(accounts[0].provider, .instagram)
        XCTAssertEqual(accounts[0].availability, .ready)
        XCTAssertEqual(accounts[1].availability, .reconnectRequired)
        XCTAssertNotEqual(accounts[2].availability, .ready)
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

    func testMalformedAndDuplicateAccountIdentifiersFailClosed() {
        for value in ["", " bad "] {
            let data = Data("{\"integrations\":[{\"id\":\"\(value)\",\"identifier\":\"youtube\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}]}".utf8)
            XCTAssertThrowsError(try PublishingWire.accounts(data))
        }
        let item = "{\"id\":\"same\",\"identifier\":\"youtube\",\"name\":\"A\",\"disabled\":false,\"inBetweenSteps\":false,\"refreshNeeded\":false}"
        XCTAssertThrowsError(try PublishingWire.accounts(Data("{\"integrations\":[\(item),\(item)]}".utf8)))
    }

    func testUploadReceiptRequiresIdentifierAndSafeMP4Path() throws {
        let valid = try PublishingWire.receipt(Data("{\"id\":\"m\",\"path\":\"https://cdn.example/file.mp4\"}".utf8), video: VideoID("v"), configuration: config())
        XCTAssertEqual(valid.id, "m")
        for path in ["file:///tmp/file.mp4", "javascript:video.mp4", "https:/video.mp4", "https://user:pass@example.com/a.mp4", "https://example.com/file.jpg", "//evil.example/file.mp4"] {
            let data = try JSONSerialization.data(withJSONObject: ["id": "m", "path": path])
            XCTAssertThrowsError(try PublishingWire.receipt(data, video: VideoID("v"), configuration: config()))
        }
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
