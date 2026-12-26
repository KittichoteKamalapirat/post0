import UniformTypeIdentifiers
import XCTest
@testable import Post0

final class SharedLinkTests: XCTestCase {
    private func savable(_ text: String) -> String? { SharedLink.savableURL(in: text)?.absoluteString }

    func testFindsEachSupportedPlatformInAPlainLink() {
        XCTAssertEqual(savable("https://www.instagram.com/reel/C8abc/"), "https://www.instagram.com/reel/C8abc/")
        XCTAssertEqual(savable("https://www.tiktok.com/@maker/video/7301"), "https://www.tiktok.com/@maker/video/7301")
        XCTAssertEqual(savable("https://vm.tiktok.com/ZMabc/"), "https://vm.tiktok.com/ZMabc/")
        XCTAssertEqual(savable("https://www.youtube.com/watch?v=abc123"), "https://www.youtube.com/watch?v=abc123")
        XCTAssertEqual(savable("https://youtu.be/abc123?si=xyz"), "https://youtu.be/abc123?si=xyz")
        XCTAssertEqual(savable("https://m.youtube.com/shorts/abc123"), "https://m.youtube.com/shorts/abc123")
    }

    func testFindsTheLinkInsideSharedText() {
        XCTAssertEqual(savable("Check this out https://www.tiktok.com/@maker/video/7301 so good"),
                       "https://www.tiktok.com/@maker/video/7301")
        XCTAssertEqual(savable("Watch this:\nhttps://youtu.be/abc123\n"), "https://youtu.be/abc123")
    }

    func testUpgradesPlainHTTPAndFindsALinkWithoutAScheme() {
        XCTAssertEqual(savable("http://www.instagram.com/reel/C8abc/"), "https://www.instagram.com/reel/C8abc/")
        XCTAssertEqual(savable("www.youtube.com/watch?v=abc123"), "https://www.youtube.com/watch?v=abc123")
    }

    func testSkipsLinksFromOtherSitesAndTakesTheFirstSavableOne() {
        XCTAssertNil(savable("https://example.com/video"))
        XCTAssertNil(savable("Mail me at someone@instagram.com"))
        XCTAssertEqual(savable("https://example.com/a then https://youtu.be/abc123"), "https://youtu.be/abc123")
    }

    func testRejectsLookalikeHosts() {
        XCTAssertNil(savable("https://notinstagram.com/reel/abc"))
        XCTAssertNil(savable("https://instagram.com.evil.example/reel/abc"))
        XCTAssertNil(savable("https://evil.example/?next=https://youtu.be/abc123#"))
        XCTAssertNil(savable("https://youtube.com@evil.example/watch"))
    }

    func testFindsNothingWithoutALink() {
        XCTAssertNil(savable(""))
        XCTAssertNil(savable("a great video about cooking"))
    }

    func testKnowsThePlatformOfALinkFromItsHostAlone() {
        func provider(_ text: String) -> Provider? { SharedLink.provider(of: URL(string: text)!) }
        XCTAssertEqual(provider("https://www.instagram.com/reel/x/"), .instagram)
        XCTAssertEqual(provider("https://vm.tiktok.com/ZM/"), .tiktok)
        XCTAssertEqual(provider("https://youtu.be/abc"), .youtube)
        XCTAssertNil(provider("https://example.com/video"))
        XCTAssertNil(provider("https://notyoutube.com/watch"))
    }

    private func provider(url: String) -> NSItemProvider {
        NSItemProvider(item: NSURL(string: url), typeIdentifier: UTType.url.identifier)
    }

    private func provider(text: String) -> NSItemProvider {
        NSItemProvider(item: text as NSString, typeIdentifier: UTType.plainText.identifier)
    }

    func testReadsTheLinkFromWhatAnotherAppShared() async {
        let link = await SharedLink.load(from: [provider(url: "https://www.instagram.com/reel/C8abc/")])
        XCTAssertEqual(link?.absoluteString, "https://www.instagram.com/reel/C8abc/")
        let fromText = await SharedLink.load(from: [provider(text: "Watch this https://youtu.be/abc123 now")])
        XCTAssertEqual(fromText?.absoluteString, "https://youtu.be/abc123")
    }

    func testAnExplicitLinkBeatsALinkInsideText() async {
        let link = await SharedLink.load(from: [provider(text: "see https://youtu.be/fromtext"),
                                                provider(url: "https://youtu.be/explicit")])
        XCTAssertEqual(link?.absoluteString, "https://youtu.be/explicit")
    }

    func testSharedContentWithoutASavableLinkFindsNothing() async {
        let none = await SharedLink.load(from: [provider(url: "https://example.com/post"), provider(text: "buy milk"),
                                                provider(url: "file:///private/var/mobile/photo.jpg")])
        XCTAssertNil(none)
        let empty = await SharedLink.load(from: [])
        XCTAssertNil(empty)
    }

    func testTheOpenLinkOfTheShareExtensionIsRecognisedExactly() {
        XCTAssertTrue(InspirationWire.isOpenURL(URL(string: "post0://inspiration")!))
        XCTAssertFalse(InspirationWire.isOpenURL(URL(string: "post0://inspiration/extra")!))
        XCTAssertFalse(InspirationWire.isOpenURL(URL(string: "post0://inspiration?next=1")!))
        XCTAssertFalse(InspirationWire.isOpenURL(URL(string: "post0://oauth")!))
        XCTAssertFalse(InspirationWire.isOpenURL(URL(string: "https://inspiration")!))
    }
}

@MainActor
final class InspirationClientTests: XCTestCase {
    func testDecodesAVideoWithNothingButItsLink() throws {
        let item = try InspirationWire.decoder.decode(Inspiration.self, from: Data("""
        {"id":"i1","url":"https://youtu.be/abc","platform":"youtube","title":null,"author":null,"cover":null,
         "note":null,"usedAt":null,"createdAt":"2026-12-18T10:00:00.000Z","channelIds":[]}
        """.utf8))
        XCTAssertEqual(item.provider, .youtube)
        XCTAssertNil(item.title)
        XCTAssertNil(item.cover)
        XCTAssertFalse(item.isUsed)
    }

    func testTheCreatorIsShownAsTheProviderNamesThem() throws {
        func video(_ platform: String, author: String?, title: String? = nil) throws -> Inspiration {
            let values = [("platform", platform), ("title", title), ("author", author)]
                .map { #""\#($0.0)":\#($0.1.map { "\"\($0)\"" } ?? "null")"# }.joined(separator: ",")
            return try InspirationWire.decoder.decode(Inspiration.self, from: Data(
                #"{"id":"i1","url":"https://youtu.be/abc",\#(values),"cover":null,"note":null,"usedAt":null,"createdAt":"2026-12-18T10:00:00Z","channelIds":[]}"#.utf8))
        }
        XCTAssertEqual(try video("youtube", author: "Rick Astley").creatorName, "Rick Astley")
        XCTAssertEqual(try video("tiktok", author: "@tiktok").creatorName, "@tiktok")
        XCTAssertEqual(try video("instagram-standalone", author: "  NASA  ").creatorName, "NASA")
        XCTAssertNil(try video("youtube", author: "  ").creatorName)
        XCTAssertNil(try video("youtube", author: nil).creatorName)
    }

    func testAVideoWithoutATitleIsNamedByItsPlatform() throws {
        let item = try InspirationWire.decoder.decode(Inspiration.self, from: Data("""
        {"id":"i1","url":"https://www.instagram.com/reel/x/","platform":"instagram-standalone","title":" ","author":null,
         "cover":null,"note":null,"usedAt":null,"createdAt":"2026-12-18T10:00:00Z","channelIds":[]}
        """.utf8))
        XCTAssertEqual(item.displayTitle, "Instagram video")
    }

    func testDecodesDatesWithAndWithoutFractionalSeconds() throws {
        func decode(_ created: String, used: String) throws -> Inspiration {
            try InspirationWire.decoder.decode(Inspiration.self, from: Data("""
            {"id":"i1","url":"https://youtu.be/abc","platform":"youtube","usedAt":"\(used)",
             "createdAt":"\(created)","channelIds":["c1","c2"]}
            """.utf8))
        }
        let fractional = try decode("2026-12-18T10:00:00.250Z", used: "2026-12-19T08:30:00.000Z")
        XCTAssertEqual(fractional.createdAt.timeIntervalSince1970, 1_797_588_000.25, accuracy: 0.001)
        XCTAssertTrue(fractional.isUsed)
        XCTAssertEqual(fractional.channelIDs, ["c1", "c2"])
        XCTAssertEqual(try decode("2026-12-18T10:00:00Z", used: "2026-12-19T08:30:00Z").createdAt.timeIntervalSince1970, 1_797_588_000)
    }

    func testInstagramStandalonePlatformMapsToTheInstagramProvider() throws {
        let item = try InspirationWire.decoder.decode(Inspiration.self, from: Data("""
        {"id":"i1","url":"https://www.instagram.com/reel/a/","platform":"instagram-standalone",
         "createdAt":"2026-12-18T10:00:00Z","channelIds":[]}
        """.utf8))
        XCTAssertEqual(item.provider, .instagram)
    }

    func testAnUnknownPlatformStillDecodesWithoutAnIcon() throws {
        let item = try InspirationWire.decoder.decode(Inspiration.self, from: Data("""
        {"id":"i1","url":"https://example.com/a","platform":"vimeo","createdAt":"2026-12-18T10:00:00Z","channelIds":[]}
        """.utf8))
        XCTAssertNil(item.provider)
    }

    func testCoversMustBeSecureExceptOnTheLocalDevelopmentServer() {
        XCTAssertNotNil(InspirationWire.coverURL("https://cdn.example/c.jpg"))
        XCTAssertNotNil(InspirationWire.coverURL("http://127.0.0.1:4010/c.jpg"))
        XCTAssertNil(InspirationWire.coverURL("http://cdn.example/c.jpg"))
        XCTAssertNil(InspirationWire.coverURL("javascript:alert(1)"))
        XCTAssertNil(InspirationWire.coverURL("https://user:pass@cdn.example/c.jpg"))
        XCTAssertNil(InspirationWire.coverURL(""))
        XCTAssertNil(InspirationWire.coverURL(nil))
    }

    func testListSendsOnlyTheFiltersThatAreOn() async throws {
        let transport = ScriptedTransport(.json(#"{"pages":3,"results":[]}"#))
        let page = try await client(transport).list(page: 2, filter: InspirationFilter(provider: .instagram, channelID: "c9", unusedOnly: true))
        XCTAssertEqual(page.pages, 3)
        let url = try XCTUnwrap(transport.requests.last?.url)
        XCTAssertEqual(url.path, "/api/inspirations")
        XCTAssertEqual(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.map { "\($0.name)=\($0.value ?? "")" },
                       ["page=2", "platform=instagram-standalone", "channelId=c9", "unused=true"])
        _ = try await client(transport).list(page: 1, filter: InspirationFilter())
        XCTAssertEqual(transport.requests.last?.url?.query, "page=1")
    }

    func testPreviewReportsAnAlreadySavedVideo() async throws {
        let transport = ScriptedTransport(.json("""
        {"url":"https://youtu.be/abc","platform":"youtube","title":"Hook","author":"@maker","cover":null,
         "saved":{"id":"i1","url":"https://youtu.be/abc","platform":"youtube","note":"first","usedAt":null,
         "createdAt":"2026-12-18T10:00:00Z","channelIds":["c1"]}}
        """))
        let preview = try await client(transport).preview(URL(string: "https://youtu.be/abc")!)
        XCTAssertEqual(preview.title, "Hook")
        XCTAssertEqual(preview.saved?.note, "first")
        XCTAssertEqual(transport.requests.last?.httpMethod, "POST")
        XCTAssertEqual(transport.requests.last?.url?.path, "/api/inspirations/preview")
    }

    func testSavingANewLinkMakesOneRequest() async throws {
        let transport = ScriptedTransport(.json(Self.saved(created: true)))
        try await client(transport).save(URL(string: "https://youtu.be/abc")!, note: "why", channelIDs: ["c1"])
        XCTAssertEqual(transport.requests.count, 1)
        let body = try Self.body(transport.requests[0])
        XCTAssertEqual(body["url"] as? String, "https://youtu.be/abc")
        XCTAssertEqual(body["note"] as? String, "why")
        XCTAssertEqual(body["channelIds"] as? [String], ["c1"])
    }

    func testSavingWithoutANoteOrChannelsLeavesThoseKeysOut() async throws {
        let transport = ScriptedTransport(.json(Self.saved(created: true)))
        try await client(transport).save(URL(string: "https://youtu.be/abc")!)
        XCTAssertEqual(Set(try Self.body(transport.requests[0]).keys), ["url"])
    }

    func testSavingALinkThatIsAlreadySavedAndUntouchedMakesOneRequest() async throws {
        let transport = ScriptedTransport(.json(Self.saved(created: false)))
        try await client(transport).save(URL(string: "https://youtu.be/abc")!)
        XCTAssertEqual(transport.requests.count, 1)
    }

    func testSavingALinkThatIsAlreadySavedAppliesWhatThePersonTyped() async throws {
        let transport = ScriptedTransport { request in
            request.httpMethod == "PUT" ? .json(Self.saved(created: true, wrapped: false, note: "new")) : .json(Self.saved(created: false))
        }
        let result = try await client(transport).save(URL(string: "https://youtu.be/abc")!, note: "new", channelIDs: [])
        XCTAssertEqual(result.note, "new")
        XCTAssertEqual(transport.requests.map(\.httpMethod), ["POST", "PUT"])
        XCTAssertEqual(transport.requests[1].url?.path, "/api/inspirations/i1")
        let body = try Self.body(transport.requests[1])
        XCTAssertEqual(body["note"] as? String, "new")
        XCTAssertEqual(body["channelIds"] as? [String], [])
        XCTAssertNil(body["used"])
    }

    func testAddingANoteThatIsAlreadyThereOrDoesNotFitChangesNothing() async throws {
        let transport = ScriptedTransport(.json(Self.saved(created: false, note: "first")))
        let video = URL(string: "https://youtu.be/abc")!
        try await client(transport).save(video, note: "first", addingToSaved: true)
        try await client(transport).save(video, note: String(repeating: "a", count: InspirationWire.maximumNoteLength), addingToSaved: true)
        XCTAssertEqual(transport.requests.map(\.httpMethod), ["POST", "POST"])
    }

    func testUpdateRemoveAndRestoreUseTheirOwnRoutes() async throws {
        let transport = ScriptedTransport { request in
            request.httpMethod == "DELETE" ? .json(#"{"id":"i1"}"#) : .json(Self.saved(created: true, wrapped: false))
        }
        let client = client(transport)
        _ = try await client.update("i1", InspirationChange(used: true))
        try await client.remove("i1")
        _ = try await client.restore("i1")
        XCTAssertEqual(transport.requests.map { "\($0.httpMethod ?? "") \($0.url?.path ?? "")" },
                       ["PUT /api/inspirations/i1", "DELETE /api/inspirations/i1", "POST /api/inspirations/i1/restore"])
        XCTAssertEqual(try Self.body(transport.requests[0])["used"] as? Bool, true)
    }

    func testTheServersReasonSurvivesARefusal() async {
        await assertFails(.rejected(InspirationWire.unsupportedLinkMessage),
                          with: .status(400, #"{"message":"\#(InspirationWire.unsupportedLinkMessage)","statusCode":400}"#))
        await assertFails(.rejected("url must be a URL"), with: .status(400, #"{"message":["url must be a URL"]}"#))
        await assertFails(.rejected("Post0 could not save this link."), with: .status(400, "<html>"))
    }

    func testStatusesAndNetworkFailuresMapToTheirOwnErrors() async {
        await assertFails(.signedOut, with: .status(401, ""))
        await assertFails(.rejected("Guest accounts cannot use this feature"),
                          with: .status(403, #"{"message":"Guest accounts cannot use this feature","statusCode":403}"#))
        await assertFails(.notFound, with: .status(404, ""))
        await assertFails(.unreachable, with: .status(500, ""))
        await assertFails(.unreachable, with: .json("<html>captive portal</html>"))
        await assertFails(.unreachable, with: .failure(URLError(.notConnectedToInternet)))
        await assertFails(.signedOut, with: .failure(SessionError.authenticationRequired))
        await assertFails(.signedOut, with: .failure(SessionError.staleSession))
    }

    private func assertFails(_ expected: InspirationError, with reply: ScriptedTransport.Reply,
                             file: StaticString = #filePath, line: UInt = #line) async {
        do {
            _ = try await client(ScriptedTransport(reply)).preview(URL(string: "https://youtu.be/abc")!)
            XCTFail("Expected \(expected)", file: file, line: line)
        } catch {
            XCTAssertEqual(error as? InspirationError, expected, file: file, line: line)
        }
    }

    private func client(_ transport: ScriptedTransport) -> InspirationClient { ScriptedTransport.client(transport) }

    static func saved(created: Bool, wrapped: Bool = true, note: String? = nil) -> String {
        let item = """
        {"id":"i1","url":"https://youtu.be/abc","platform":"youtube","note":\(note.map { "\"\($0)\"" } ?? "null"),
         "usedAt":null,"createdAt":"2026-12-18T10:00:00Z","channelIds":[]}
        """
        return wrapped ? #"{"inspiration":\#(item),"created":\#(created)}"# : item
    }

    static func body(_ request: URLRequest) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(request.httpBody)) as? [String: Any])
    }
}

@MainActor
final class InspirationOutboxTests: XCTestCase {
    private var directory: URL!
    private var outbox: InspirationOutbox!
    private let video = URL(string: "https://youtu.be/abc")!

    override func setUp() {
        directory = FileManager.default.temporaryDirectory.appendingPathComponent("outbox-" + UUID().uuidString)
        outbox = InspirationOutbox(directory: directory)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: directory)
    }

    private func item(_ scope: String = "m|w1", at time: TimeInterval = 0, note: String? = nil, channelIDs: [String]? = nil,
                      addsToSaved: Bool = false) -> OutboxItem {
        OutboxItem(scope: scope, url: video, note: note, channelIDs: channelIDs, addsToSaved: addsToSaved, createdAt: Date(timeIntervalSince1970: time))
    }

    func testItemsComeBackOldestFirstForOneMemberAndWorkspaceOnly() throws {
        let newest = item(at: 20), oldest = item(at: 10), elsewhere = item("m|w2", at: 5), otherMember = item("n|w1", at: 6)
        for value in [newest, oldest, elsewhere, otherMember] { try outbox.add(value) }
        XCTAssertEqual(outbox.items(scope: "m|w1"), [oldest, newest])
        XCTAssertEqual(outbox.items(scope: "m|w2"), [elsewhere])
        XCTAssertEqual(outbox.items(scope: "nobody|w1"), [])
    }

    func testAnEmptyOrMissingOutboxHasNoItems() {
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
    }

    func testAFileThatIsNotAnItemIsIgnored() throws {
        try outbox.add(item())
        try Data("not json".utf8).write(to: directory.appendingPathComponent("broken.json"))
        try Data("{}".utf8).write(to: directory.appendingPathComponent("notes.txt"))
        XCTAssertEqual(outbox.items(scope: "m|w1").count, 1)
    }

    func testSentItemsLeaveTheOutbox() async throws {
        try outbox.add(item(note: "why"))
        let transport = ScriptedTransport(.json(InspirationClientTests.saved(created: true)))
        let result = await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(result, InspirationOutbox.Result(sent: 1))
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
        XCTAssertEqual(try InspirationClientTests.body(transport.requests[0])["note"] as? String, "why")
    }

    func testAnotherWorkspacesItemIsNeverSent() async throws {
        let mine = item("m|w1"), theirs = item("m|w2")
        try outbox.add(mine)
        try outbox.add(theirs)
        let transport = ScriptedTransport(.json(InspirationClientTests.saved(created: true)))
        await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(transport.requests.count, 1)
        XCTAssertEqual(outbox.items(scope: "m|w2"), [theirs])
    }

    func testAWorkspaceSwitchStopsTheRunAndKeepsTheRest() async throws {
        let first = item(at: 1), second = item(at: 2)
        try outbox.add(first)
        try outbox.add(second)
        let transport = ScriptedTransport(.json(InspirationClientTests.saved(created: true)))
        await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport),
                          while: { transport.requests.isEmpty })
        XCTAssertEqual(transport.requests.count, 1)
        XCTAssertEqual(outbox.items(scope: "m|w1"), [second])
    }

    func testAFailedSendKeepsTheItemAndStopsTheRun() async throws {
        let first = item(at: 1), second = item(at: 2)
        try outbox.add(first)
        try outbox.add(second)
        let transport = ScriptedTransport(.failure(URLError(.notConnectedToInternet)))
        await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(outbox.items(scope: "m|w1"), [first, second])
        XCTAssertEqual(transport.requests.count, 1)
    }

    func testARefusedItemIsDroppedWithItsReasonAndTheRestStillGoOut() async throws {
        let refused = item(at: 1), fine = item(at: 2)
        try outbox.add(refused)
        try outbox.add(fine)
        var calls = 0
        let transport = ScriptedTransport { _ in
            calls += 1
            return calls == 1 ? .status(400, #"{"message":"no"}"#) : .json(InspirationClientTests.saved(created: true))
        }
        let result = await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(result, InspirationOutbox.Result(sent: 1, refusal: "no"))
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
    }

    func testASignedOutSessionKeepsEveryItem() async throws {
        try outbox.add(item(at: 1))
        let transport = ScriptedTransport(.status(401, ""))
        await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(outbox.items(scope: "m|w1").count, 1)
    }

    func testSavingAnAlreadySavedLinkTwiceStillClearsTheOutbox() async throws {
        try outbox.add(item(at: 1))
        try outbox.add(item(at: 2))
        let transport = ScriptedTransport(.json(InspirationClientTests.saved(created: false)))
        await outbox.send(scope: "m|w1", knownChannelIDs: [], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
        XCTAssertEqual(transport.requests.map(\.httpMethod), ["POST", "POST"])
    }

    func testWaitingNoteAndChannelsAreAppliedToAnAlreadySavedLink() async throws {
        try outbox.add(item(note: "later", channelIDs: ["c1", "gone"]))
        let transport = ScriptedTransport { request in
            request.httpMethod == "PUT" ? .json(InspirationClientTests.saved(created: true, wrapped: false)) : .json(InspirationClientTests.saved(created: false))
        }
        await outbox.send(scope: "m|w1", knownChannelIDs: ["c1", "c2"], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(transport.requests.map(\.httpMethod), ["POST", "PUT"])
        XCTAssertEqual(try InspirationClientTests.body(transport.requests[1])["channelIds"] as? [String], ["c1"])
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
    }

    func testAWaitingSaveMadeWithoutSeeingTheFirstOneAddsToIt() async throws {
        try outbox.add(item(note: "later", channelIDs: ["c1"], addsToSaved: true))
        let transport = ScriptedTransport { request in
            request.httpMethod == "PUT"
                ? .json(InspirationClientTests.saved(created: true, wrapped: false))
                : .json(InspirationClientTests.saved(created: false, note: "first"))
        }
        await outbox.send(scope: "m|w1", knownChannelIDs: ["c1"], using: ScriptedTransport.client(transport), while: { true })
        XCTAssertEqual(try InspirationClientTests.body(transport.requests[1])["note"] as? String, "first\nlater")
    }

    func testChannelsThatAreAllGoneAreLeftAloneRatherThanCleared() {
        XCTAssertNil(item(channelIDs: ["gone"]).channelIDs(within: ["c1"]))
        XCTAssertEqual(item(channelIDs: []).channelIDs(within: ["c1"]), [])
        XCTAssertNil(item(channelIDs: nil).channelIDs(within: ["c1"]))
        XCTAssertEqual(item(channelIDs: ["c1", "gone"]).channelIDs(within: ["c1"]), ["c1"])
    }
}

@MainActor
final class ChannelSnapshotTests: XCTestCase {
    func testASnapshotIsOnlyReadBackForItsOwnWorkspace() throws {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("snap-\(UUID().uuidString)/channels.json")
        defer { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        let store = ChannelSnapshotStore(file: file)
        let channel = ChannelSummary(id: "c1", name: "Shane Cooks", provider: .tiktok, pictureURL: URL(string: "https://cdn.example/a.jpg"))
        XCTAssertEqual(store.load(scope: "m|w1"), [])
        try store.save(ChannelSnapshot(scope: "m|w1", channels: [channel]))
        XCTAssertEqual(store.load(scope: "m|w1"), [channel])
        XCTAssertEqual(store.load(scope: "m|w2"), [])
        store.clear()
        XCTAssertEqual(store.load(scope: "m|w1"), [])
    }

    func testAChannelLabelIsItsFirstWord() {
        XCTAssertEqual(ChannelSummary(id: "c", name: "Shane Cooks", provider: .tiktok, pictureURL: nil).label, "Shane")
        XCTAssertEqual(ChannelSummary(id: "c", name: "  ", provider: .tiktok, pictureURL: nil).label, "TikTok")
    }
}

@MainActor
final class ScriptedTransport: InspirationTransport {
    enum Reply {
        case json(String)
        case status(Int, String)
        case failure(any Error)
    }

    private(set) var requests: [URLRequest] = []
    /// How long the server takes to answer a request. The answer is decided when the request arrives.
    var delay: (URLRequest) -> Duration = { _ in .zero }
    private let respond: (URLRequest) -> Reply

    init(_ reply: Reply) { respond = { _ in reply } }
    init(_ respond: @escaping (URLRequest) -> Reply) { self.respond = respond }

    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        requests.append(request)
        let status: Int, body: String
        switch respond(request) {
        case .json(let text): (status, body) = (200, text)
        case .status(let code, let text): (status, body) = (code, text)
        case .failure(let error): throw error
        }
        let wait = delay(request)
        if wait > .zero { try await Task.sleep(for: wait) }
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
        return (Data(body.utf8), response)
    }

    static func client(_ transport: ScriptedTransport) -> InspirationClient {
        InspirationClient(
            configuration: try! SessionConfiguration(frontendBaseURL: URL(string: "https://post0.example")!,
                                                    apiBaseURL: URL(string: "https://post0.example/api")!),
            transport: transport)
    }
}
