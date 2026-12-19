import XCTest
@testable import Post0

@MainActor
final class InspirationLibraryTests: XCTestCase {
    private func library(_ transport: ScriptedTransport) -> InspirationLibrary {
        InspirationLibrary(client: ScriptedTransport.client(transport))
    }

    private static func item(_ id: String, note: String? = nil, used: Bool = false, at hour: Int = 10) -> String {
        """
        {"id":"\(id)","url":"https://youtu.be/\(id)","platform":"youtube","title":null,"author":null,"cover":null,
         "note":\(note.map { "\"\($0)\"" } ?? "null"),"usedAt":\(used ? "\"2026-12-18T12:00:00Z\"" : "null"),
         "createdAt":"2026-12-18T\(String(format: "%02d", hour)):00:00Z","channelIds":[]}
        """
    }

    private static func page(_ pages: Int, _ items: String...) -> String {
        #"{"pages":\#(pages),"results":[\#(items.joined(separator: ","))]}"#
    }

    func testReloadShowsTheFirstPageAndAnEmptyLibraryIsLoadedNotFailed() async {
        let full = library(ScriptedTransport(.json(Self.page(1, Self.item("a"), Self.item("b")))))
        await full.reload()
        XCTAssertEqual(full.items.map(\.id), ["a", "b"])
        XCTAssertEqual(full.phase, .loaded)

        let empty = library(ScriptedTransport(.json(Self.page(0))))
        await empty.reload()
        XCTAssertEqual(empty.items, [])
        XCTAssertEqual(empty.phase, .loaded)
    }

    func testAFailedFirstLoadFailsButAFailedRefreshKeepsWhatIsShown() async {
        var fail = false
        let transport = ScriptedTransport { _ in fail ? .failure(URLError(.notConnectedToInternet)) : .json(Self.page(1, Self.item("a"))) }
        let library = library(transport)
        fail = true
        await library.reload()
        XCTAssertEqual(library.phase, .failed)

        fail = false
        await library.reload()
        fail = true
        await library.reload()
        XCTAssertEqual(library.phase, .loaded)
        XCTAssertEqual(library.items.map(\.id), ["a"])
        XCTAssertNotNil(library.banner)
    }

    func testLoadMoreAppendsTheNextPageOnceAndSkipsDuplicates() async {
        let transport = ScriptedTransport { request in
            request.url?.query?.contains("page=2") == true
                ? .json(Self.page(2, Self.item("b"), Self.item("a")))
                : .json(Self.page(2, Self.item("a")))
        }
        let library = library(transport)
        await library.reload()
        XCTAssertTrue(library.canLoadMore)
        await library.loadMore()
        await library.loadMore()
        XCTAssertEqual(library.items.map(\.id), ["a", "b"])
        XCTAssertFalse(library.canLoadMore)
        XCTAssertEqual(transport.requests.count, 2)
    }

    func testChangingTheFilterAsksTheServerAndStartsOver() async {
        let transport = ScriptedTransport(.json(Self.page(1, Self.item("a"))))
        let library = library(transport)
        await library.reload()
        await library.apply(InspirationFilter(provider: .tiktok, channelID: nil, unusedOnly: true))
        XCTAssertEqual(transport.requests.last?.url?.query, "page=1&platform=tiktok&unused=true")
        library.reset()
        XCTAssertEqual(library.filter, InspirationFilter())
        XCTAssertEqual(library.items, [])
    }

    func testMarkingUsedShowsAtOnceAndIsUndoneWhenTheServerRefuses() async {
        var refuse = false
        let transport = ScriptedTransport { request in
            if request.httpMethod == "PUT" { return refuse ? .status(500, "") : .json(Self.item("a", used: true)) }
            return .json(Self.page(1, Self.item("a")))
        }
        let library = library(transport)
        await library.reload()
        await library.setUsed("a", true)
        XCTAssertTrue(library.items[0].isUsed)

        refuse = true
        await library.setUsed("a", false)
        XCTAssertTrue(library.items[0].isUsed)
        XCTAssertEqual(library.banner?.message, "Couldn’t update this video. Try again.")
    }

    func testChannelsAreSentAsTheWholeNewList() async throws {
        let transport = ScriptedTransport { request in
            request.httpMethod == "PUT" ? .json(Self.item("a")) : .json(Self.page(1, Self.item("a")))
        }
        let library = library(transport)
        await library.reload()
        await library.setChannel("a", "c1", on: true)
        let body = try InspirationClientTests.body(try XCTUnwrap(transport.requests.last))
        XCTAssertEqual(body["channelIds"] as? [String], ["c1"])
    }

    func testANoteThatCouldNotBeSavedIsKeptAndSentOnTheNextTry() async throws {
        var refuse = true
        let transport = ScriptedTransport { request in
            if request.httpMethod == "PUT" { return refuse ? .failure(URLError(.notConnectedToInternet)) : .json(Self.item("a", note: "why")) }
            return .json(Self.page(1, Self.item("a", note: refuse ? nil : "why")))
        }
        let library = library(transport)
        await library.reload()
        library.typeNote("a", "why")
        let first = await library.flushNote("a")
        XCTAssertFalse(first)
        XCTAssertEqual(library.unsyncedNotes["a"], "why")

        refuse = false
        await library.reload()
        XCTAssertNil(library.unsyncedNotes["a"])
        XCTAssertEqual(library.items.first?.note, "why")
        let sent = try transport.requests.filter { $0.httpMethod == "PUT" }.map { try InspirationClientTests.body($0)["note"] as? String }
        XCTAssertEqual(sent, ["why", "why"])
    }

    /// A server that keeps one video "a" and answers each edit with what it has stored, the first one slowly.
    private func slowServer() -> ScriptedTransport {
        var channelIDs: [String] = [], note = "", edits = 0
        let transport = ScriptedTransport { request in
            if request.httpMethod == "PUT" {
                let body = try! InspirationClientTests.body(request)
                channelIDs = body["channelIds"] as? [String] ?? channelIDs
                note = body["note"] as? String ?? note
            }
            let item = Self.item("a", note: note.isEmpty ? nil : note)
                .replacingOccurrences(of: #""channelIds":[]"#, with: "\"channelIds\":\(channelIDs)")
            return .json(request.httpMethod == "PUT" ? item : Self.page(1, item))
        }
        transport.delay = { request in
            guard request.httpMethod == "PUT" else { return .zero }
            edits += 1
            return edits == 1 ? .milliseconds(80) : .zero
        }
        return transport
    }

    func testTwoQuickChannelTapsKeepBothChannels() async {
        let library = library(slowServer())
        await library.reload()
        async let first: Void = library.setChannel("a", "c1", on: true)
        async let second: Void = library.setChannel("a", "c2", on: true)
        _ = await (first, second)
        XCTAssertEqual(library.items[0].channelIDs.sorted(), ["c1", "c2"])
    }

    func testTypingBackWhileANoteIsBeingSentStillEndsOnWhatWasTypedLast() async throws {
        let transport = slowServer()
        let library = library(transport)
        await library.reload()
        library.typeNote("a", "draft")
        async let sending = library.flushNote("a")
        while transport.requests.count < 2 { await Task.yield() }
        library.typeNote("a", "")
        _ = await sending
        await library.flushNote("a")
        XCTAssertNil(library.items[0].note)
        XCTAssertEqual(library.unsyncedNotes, [:])
    }

    func testAfterARemovalNoVideoIsSkippedOnTheNextPage() async {
        var ids = ["a", "b", "c", "d"]
        let transport = ScriptedTransport { request in
            if request.httpMethod == "DELETE" {
                ids.removeAll { $0 == "a" }
                return .json(#"{"id":"a"}"#)
            }
            let page = request.url?.query?.contains("page=2") == true ? 1 : 0
            let shown = ids.dropFirst(page * 2).prefix(2).map { Self.item($0) }.joined(separator: ",")
            return .json(#"{"pages":2,"results":[\#(shown)]}"#)
        }
        let library = library(transport)
        await library.reload()
        await library.remove("a")
        await library.loadMore()
        XCTAssertEqual(library.items.map(\.id), ["b", "c"])
        await library.loadMore()
        XCTAssertEqual(library.items.map(\.id), ["b", "c", "d"])
    }

    func testAnEditThatFailsAfterTheWorkspaceChangedSaysNothing() async {
        let transport = ScriptedTransport { request in
            request.httpMethod == "PUT" ? .status(404, "") : .json(Self.page(1, Self.item("a")))
        }
        transport.delay = { $0.httpMethod == "PUT" ? .milliseconds(50) : .zero }
        let library = library(transport)
        await library.reload()
        async let edit: Void = library.setUsed("a", true)
        while transport.requests.count < 2 { await Task.yield() }
        library.reset()
        await edit
        XCTAssertNil(library.banner)
    }

    func testTypingBackToTheSavedNoteSendsNothing() async {
        let transport = ScriptedTransport(.json(Self.page(1, Self.item("a", note: "saved"))))
        let library = library(transport)
        await library.reload()
        library.typeNote("a", "saved!")
        XCTAssertEqual(library.unsyncedNotes["a"], "saved!")
        library.typeNote("a", "saved")
        XCTAssertNil(library.unsyncedNotes["a"])
        let flushed = await library.flushNote("a")
        XCTAssertTrue(flushed)
        XCTAssertEqual(transport.requests.count, 1)
    }

    func testRemovingOffersUndoAndRestoringPutsTheVideoBackInOrder() async {
        let transport = ScriptedTransport { request in
            switch (request.httpMethod ?? "", request.url?.path ?? "") {
            case ("DELETE", _): .json(#"{"id":"b"}"#)
            case ("POST", _): .json(Self.item("b", at: 11))
            default: .json(Self.page(1, Self.item("b", at: 11), Self.item("a", at: 10)))
            }
        }
        let library = library(transport)
        await library.reload()
        await library.remove("b")
        XCTAssertEqual(library.items.map(\.id), ["a"])
        XCTAssertEqual(library.banner?.undo?.id, "b")

        await library.undoRemoval()
        XCTAssertEqual(library.items.map(\.id), ["b", "a"])
        XCTAssertNil(library.banner)
    }

    func testAVideoTheServerWouldNotRemoveStaysInTheList() async {
        let transport = ScriptedTransport { request in
            request.httpMethod == "DELETE" ? .status(500, "") : .json(Self.page(1, Self.item("a")))
        }
        let library = library(transport)
        await library.reload()
        await library.remove("a")
        XCTAssertEqual(library.items.map(\.id), ["a"])
        XCTAssertNil(library.banner?.undo)
    }

    func testResetForgetsEverythingTheLastPersonSaved() async {
        let library = library(ScriptedTransport(.json(Self.page(1, Self.item("a")))))
        await library.reload()
        library.typeNote("a", "private")
        library.reset()
        XCTAssertEqual(library.items, [])
        XCTAssertEqual(library.unsyncedNotes, [:])
        XCTAssertEqual(library.phase, .loading)
    }

    func testSyncGivesTheShareExtensionTheChannelsAndSendsWhatWasSavedOffline() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("sync-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let outbox = InspirationOutbox(directory: directory.appendingPathComponent("Outbox"))
        let snapshots = ChannelSnapshotStore(file: directory.appendingPathComponent("channels.json"))
        let video = URL(string: "https://youtu.be/abc")!
        let mine = OutboxItem(scope: "m|w1", url: video, note: "why", channelIDs: ["c1"], addsToSaved: false)
        let theirs = OutboxItem(scope: "m|w2", url: video, note: nil, channelIDs: nil, addsToSaved: false)
        try outbox.add(mine)
        try outbox.add(theirs)
        let transport = ScriptedTransport { request in
            request.httpMethod == "POST" ? .json(InspirationClientTests.saved(created: true)) : .json(Self.page(1, Self.item("a")))
        }
        let library = InspirationLibrary(client: ScriptedTransport.client(transport), outbox: outbox, snapshots: snapshots)
        let channel = ChannelSummary(id: "c1", name: "Kodoku", provider: .youtube, pictureURL: nil)

        await library.syncWithShareExtension(scope: "m|w1", channels: [channel], while: { true })

        XCTAssertEqual(snapshots.load(scope: "m|w1"), [channel])
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
        XCTAssertEqual(outbox.items(scope: "m|w2"), [theirs])
        XCTAssertEqual(try InspirationClientTests.body(transport.requests[0])["channelIds"] as? [String], ["c1"])
        XCTAssertEqual(library.items.map(\.id), ["a"])
    }

    func testAnOfflineSaveTheServerRefusesIsToldToThePerson() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("sync-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let outbox = InspirationOutbox(directory: directory)
        try outbox.add(OutboxItem(scope: "m|w1", url: URL(string: "https://youtu.be/abc")!, note: nil, channelIDs: nil, addsToSaved: true))
        let library = InspirationLibrary(client: ScriptedTransport.client(ScriptedTransport(.status(400, #"{"message":"No."}"#))), outbox: outbox)
        await library.syncWithShareExtension(scope: "m|w1", channels: [], while: { true })
        XCTAssertEqual(library.banner?.message, "A video you shared while offline couldn’t be saved. No.")
        XCTAssertEqual(outbox.items(scope: "m|w1"), [])
    }

    func testSyncWithNothingWaitingDoesNotTouchTheLibrary() async {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("sync-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let transport = ScriptedTransport(.json(Self.page(1, Self.item("a"))))
        let library = InspirationLibrary(client: ScriptedTransport.client(transport),
                                         outbox: InspirationOutbox(directory: directory.appendingPathComponent("Outbox")),
                                         snapshots: ChannelSnapshotStore(file: directory.appendingPathComponent("channels.json")))
        await library.syncWithShareExtension(scope: "m|w1", channels: [], while: { true })
        XCTAssertTrue(transport.requests.isEmpty)
    }

    func testResetTakesTheChannelsBackOutOfTheSharedContainer() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("sync-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let snapshots = ChannelSnapshotStore(file: directory.appendingPathComponent("channels.json"))
        let channel = ChannelSummary(id: "c1", name: "Kodoku", provider: .youtube, pictureURL: nil)
        try snapshots.save(ChannelSnapshot(scope: "m|w1", channels: [channel]))
        InspirationLibrary(client: ScriptedTransport.client(ScriptedTransport(.json("{}"))), snapshots: snapshots).reset()
        XCTAssertEqual(snapshots.load(scope: "m|w1"), [])
    }

    func testTheShareExtensionsOpenLinkAsksForTheInspirationTab() async {
        let model = AppModel.fixture()
        XCTAssertFalse(model.opensInspiration)
        await model.handleOpenURL(InspirationWire.openURL)
        XCTAssertTrue(model.opensInspiration)
        XCTAssertNil(model.errorMessage)
    }
}
