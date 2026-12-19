import UniformTypeIdentifiers
import XCTest
@testable import Post0

/// Runs the shared-session transport's requests through a scripted server.
@MainActor
private struct ScriptedExecutor: SessionHTTPExecutor {
    let transport: ScriptedTransport
    func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) { try await transport.send(request) }
}

@MainActor
final class ShareModelTests: XCTestCase {
    private var directory: URL!
    private let store = MemorySharedSessionStore()
    private let reel = "https://www.instagram.com/reel/C8abc/"
    private let instagram = ChannelSummary(id: "c1", name: "Kodoku", provider: .instagram, pictureURL: nil)
    private let tiktok = ChannelSummary(id: "c2", name: "Kodoku", provider: .tiktok, pictureURL: nil)

    override func setUp() {
        directory = FileManager.default.temporaryDirectory.appendingPathComponent("share-" + UUID().uuidString)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: directory)
    }

    private var outbox: InspirationOutbox { InspirationOutbox(directory: directory.appendingPathComponent("Outbox")) }

    private static func saved(note: String?, channels: [String]) -> String {
        """
        {"id":"i1","url":"https://www.instagram.com/reel/C8abc/","platform":"instagram-standalone","title":null,"author":null,
         "cover":null,"note":\(note.map { "\"\($0)\"" } ?? "null"),"usedAt":null,"createdAt":"2026-12-18T10:00:00Z",
         "channelIds":[\(channels.map { "\"\($0)\"" }.joined(separator: ","))]}
        """
    }

    private static func preview(saved: String? = nil) -> String {
        """
        {"url":"https://www.instagram.com/reel/C8abc/","platform":"instagram-standalone","title":"Tomato chicken",
         "author":"weeknight.pan","cover":null,"saved":\(saved ?? "null")}
        """
    }

    private func providers(_ text: String? = nil) -> [NSItemProvider] {
        [NSItemProvider(item: NSURL(string: text ?? reel), typeIdentifier: UTType.url.identifier)]
    }

    /// A model for a signed-in person whose workspace is `m|w1`, talking to `respond`.
    private func makeModel(scope: String? = "m|w1", signedIn: Bool = true,
                       _ respond: @escaping (URLRequest) -> ScriptedTransport.Reply) async throws
        -> (ShareModel, ScriptedTransport) {
        let transport = ScriptedTransport(respond)
        let configuration = try SessionConfiguration(frontendBaseURL: URL(string: "https://app.example.com")!,
                                                    apiBaseURL: URL(string: "https://app.example.com/api")!)
        let cookie = HTTPCookie(properties: [.name: "auth", .value: "test-only", .domain: ".example.com", .path: "/", .secure: "TRUE"])!
        if signedIn { await store.save(SharedSessionRecord(configuration: configuration, cookies: [cookie], scope: scope)) }
        let snapshots = ChannelSnapshotStore(file: directory.appendingPathComponent("channels.json"))
        try snapshots.save(ChannelSnapshot(scope: "m|w1", channels: [instagram, tiktok]))
        return (ShareModel(sessions: store, snapshots: snapshots, outbox: outbox, executor: ScriptedExecutor(transport: transport)),
                transport)
    }

    private func server(preview: ScriptedTransport.Reply, post: ScriptedTransport.Reply? = nil,
                        put: ScriptedTransport.Reply? = nil) -> (URLRequest) -> ScriptedTransport.Reply {
        { request in
            switch (request.httpMethod ?? "", request.url?.lastPathComponent ?? "") {
            case ("POST", "preview"): preview
            case ("POST", _): post ?? .json(#"{"inspiration":\#(Self.saved(note: nil, channels: [])),"created":true}"#)
            default: put ?? .json(Self.saved(note: "second", channels: []))
            }
        }
    }

    func testALinkPost0CannotSaveIsExplainedWithoutAnyRequest() async throws {
        let (model, transport) = try await makeModel(server(preview: .json(Self.preview())))
        await model.start(with: providers("https://example.com/video"))
        XCTAssertEqual(model.stage, .unsupported(InspirationWire.unsupportedLinkMessage))
        XCTAssertTrue(transport.requests.isEmpty)
    }

    func testWithoutASharedSessionThePersonIsToldToSignIn() async throws {
        let (model, transport) = try await makeModel(signedIn: false, server(preview: .json(Self.preview())))
        await model.start(with: providers())
        XCTAssertEqual(model.stage, .signedOut)
        XCTAssertTrue(transport.requests.isEmpty)
    }

    func testAServerThatRefusesTheSessionShowsSignedOut() async throws {
        let (model, _) = try await makeModel(server(preview: .status(401, "")))
        await model.start(with: providers())
        XCTAssertEqual(model.stage, .signedOut)
    }

    func testThePreviewFillsTheRowAndTheChannelsComeFromThisWorkspace() async throws {
        let (model, _) = try await makeModel(server(preview: .json(Self.preview())))
        await model.start(with: providers())
        XCTAssertEqual(model.stage, .editing)
        XCTAssertEqual(model.channels, [instagram, tiktok])
        guard case .loaded(let preview) = model.preview else { return XCTFail("preview not loaded") }
        XCTAssertEqual(preview.displayTitle, "Tomato chicken")
        XCTAssertEqual(preview.creatorName, "weeknight.pan")
        XCTAssertNil(model.alreadySaved)

        let (elsewhere, _) = try await makeModel(scope: "m|w2", server(preview: .json(Self.preview())))
        await elsewhere.start(with: providers())
        XCTAssertEqual(elsewhere.channels, [])
    }

    func testSavingStillWorksWhenThereIsNoPreviewAndSendsWhatWasChosen() async throws {
        let (model, transport) = try await makeModel(server(preview: .failure(URLError(.timedOut))))
        await model.start(with: providers())
        XCTAssertEqual(model.preview, .unavailable)
        model.setNote("  Love the overhead shot  ")
        model.setChannel("c2", on: true)
        model.setChannel("c1", on: true)
        await model.save()
        XCTAssertEqual(model.stage, .saved(.saved))
        let body = try InspirationClientTests.body(transport.requests[1])
        XCTAssertEqual(body["note"] as? String, "Love the overhead shot")
        XCTAssertEqual(body["channelIds"] as? [String], ["c1", "c2"])
    }

    func testSavingWithNothingTypedSendsOnlyTheLink() async throws {
        let (model, transport) = try await makeModel(server(preview: .json(Self.preview())))
        await model.start(with: providers())
        model.setNote("   ")
        await model.save()
        XCTAssertEqual(model.stage, .saved(.saved))
        XCTAssertEqual(Set(try InspirationClientTests.body(transport.requests[1]).keys), ["url"])
    }

    func testAnAlreadySavedVideoShowsItsFirstSaveAndAnUntouchedUpdateSendsNothing() async throws {
        let first = Self.saved(note: "first", channels: ["c1", "gone"])
        let (model, transport) = try await makeModel(server(preview: .json(Self.preview(saved: first))))
        await model.start(with: providers())
        XCTAssertEqual(model.alreadySaved?.id, "i1")
        XCTAssertEqual(model.note, "first")
        XCTAssertEqual(model.selectedChannelIDs, ["c1", "gone"])
        await model.save()
        XCTAssertEqual(model.stage, .saved(.updated))
        XCTAssertEqual(transport.requests.count, 1)
    }

    func testUpdatingChangesOnlyWhatWasEdited() async throws {
        let first = Self.saved(note: "first", channels: ["c1"])
        let (model, transport) = try await makeModel(server(
            preview: .json(Self.preview(saved: first)),
            post: .json(#"{"inspiration":\#(first),"created":false}"#)))
        await model.start(with: providers())
        model.setNote("second")
        await model.save()
        XCTAssertEqual(model.stage, .saved(.updated))
        XCTAssertEqual(transport.requests.map(\.httpMethod), ["POST", "POST", "PUT"])
        XCTAssertEqual(Set(try InspirationClientTests.body(transport.requests[2]).keys), ["note"])
    }

    func testClearingTheNoteOfASavedVideoSendsAnEmptyNote() async throws {
        let first = Self.saved(note: "first", channels: ["c1"])
        let (model, transport) = try await makeModel(server(
            preview: .json(Self.preview(saved: first)),
            post: .json(#"{"inspiration":\#(first),"created":false}"#)))
        await model.start(with: providers())
        model.setNote("")
        model.setChannel("c1", on: false)
        await model.save()
        let body = try InspirationClientTests.body(transport.requests[2])
        XCTAssertEqual(body["note"] as? String, "")
        XCTAssertEqual(body["channelIds"] as? [String], [])
    }

    func testWhatWasTypedBeforeThePreviewArrivedIsKept() async throws {
        let (model, _) = try await makeModel(server(preview: .json(Self.preview(saved: Self.saved(note: "first", channels: ["c1"])))))
        model.setNote("mine")
        model.setChannel("c2", on: true)
        await model.start(with: providers())
        XCTAssertEqual(model.note, "mine")
        XCTAssertEqual(model.selectedChannelIDs, ["c2"])
    }

    func testANoteTypedWithoutSeeingTheFirstSaveIsAddedToIt() async throws {
        let first = Self.saved(note: "first", channels: ["c1"])
        let (model, transport) = try await makeModel(server(
            preview: .failure(URLError(.timedOut)),
            post: .json(#"{"inspiration":\#(first),"created":false}"#)))
        await model.start(with: providers())
        model.setNote("second")
        model.setChannel("c2", on: true)
        await model.save()
        let body = try InspirationClientTests.body(transport.requests[2])
        XCTAssertEqual(body["note"] as? String, "first\nsecond")
        XCTAssertEqual(body["channelIds"] as? [String], ["c1", "c2"])
    }

    func testThePreviewThatArrivesDuringAFailedSaveIsShown() async throws {
        let (model, transport) = try await makeModel(scope: nil, server(preview: .json(Self.preview()), post: .failure(URLError(.timedOut))))
        transport.delay = { $0.url?.lastPathComponent == "preview" ? .milliseconds(60) : .zero }
        async let started: Void = model.start(with: providers())
        while model.stage != .editing { await Task.yield() }
        await model.save()
        await started
        XCTAssertEqual(model.stage, .editing)
        guard case .loaded = model.preview else { return XCTFail("the preview was dropped") }
    }

    func testWithoutAConnectionTheSaveIsKeptOnThePhoneForThisWorkspace() async throws {
        let (model, _) = try await makeModel(server(preview: .failure(URLError(.notConnectedToInternet)),
                                               post: .failure(URLError(.notConnectedToInternet))))
        await model.start(with: providers())
        model.setNote("why")
        model.setChannel("c1", on: true)
        await model.save()
        XCTAssertEqual(model.stage, .saved(.onThisPhone))
        let kept = try XCTUnwrap(outbox.items(scope: "m|w1").first)
        XCTAssertEqual(kept.url.absoluteString, reel)
        XCTAssertEqual(kept.note, "why")
        XCTAssertEqual(kept.channelIDs, ["c1"])
        XCTAssertTrue(kept.addsToSaved)
        XCTAssertEqual(outbox.items(scope: "m|w2"), [])
    }

    func testASaveThatCannotBeKeptStaysOpenWithTheNote() async throws {
        let (model, _) = try await makeModel(scope: nil, server(preview: .failure(URLError(.notConnectedToInternet)),
                                                            post: .failure(URLError(.notConnectedToInternet))))
        await model.start(with: providers())
        model.setNote("why")
        await model.save()
        XCTAssertEqual(model.stage, .editing)
        XCTAssertNotNil(model.failure)
        XCTAssertEqual(model.note, "why")
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: directory.path).filter { $0 == "Outbox" }, [])
    }

    func testAnUnsupportedLinkTheServerRefusesSaysWhatWorks() async throws {
        let refusal = ScriptedTransport.Reply.status(400, #"{"message":"\#(InspirationWire.unsupportedLinkMessage)"}"#)
        let (atPreview, _) = try await makeModel(server(preview: refusal))
        await atPreview.start(with: providers())
        XCTAssertEqual(atPreview.stage, .unsupported(InspirationWire.unsupportedLinkMessage))

        let (atSave, _) = try await makeModel(server(preview: .failure(URLError(.timedOut)), post: refusal))
        await atSave.start(with: providers())
        await atSave.save()
        XCTAssertEqual(atSave.stage, .unsupported(InspirationWire.unsupportedLinkMessage))
    }

    func testASessionTheServerEndsWhileSavingShowsSignedOut() async throws {
        let (model, _) = try await makeModel(server(preview: .failure(URLError(.timedOut)), post: .status(401, "")))
        await model.start(with: providers())
        await model.save()
        XCTAssertEqual(model.stage, .signedOut)
    }

    func testTheNoteIsLimitedToWhatTheServerAccepts() async throws {
        let (model, _) = try await makeModel(server(preview: .json(Self.preview())))
        model.setNote(String(repeating: "a", count: InspirationWire.maximumNoteLength + 50))
        XCTAssertEqual(model.note.count, InspirationWire.maximumNoteLength)
    }

    func testStartingAgainDoesNotReadTheLinkTwice() async throws {
        let (model, transport) = try await makeModel(server(preview: .json(Self.preview())))
        await model.start(with: providers())
        await model.start(with: providers())
        XCTAssertEqual(transport.requests.count, 1)
    }
}
