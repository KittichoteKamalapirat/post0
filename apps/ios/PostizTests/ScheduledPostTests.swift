import XCTest
@testable import Postiz

@MainActor
final class ScheduledPostTests: XCTestCase {
    private let future = Date().addingTimeInterval(86_400)

    private func row(id: String = "video-1", recurring: Bool = false) throws -> PublicationRow {
        PublicationRow(id: try PostID(id),
                       channel: PublicationChannel(id: try AccountID("ig"), name: "Practice",
                                                   platform: .supported(.instagram), picture: nil),
                       preview: "Truncated", publishTime: future,
                       status: .pending(scheduledFor: future), isRecurring: recurring)
    }

    private func client(_ stub: ScheduleStub) throws -> ScheduleClient {
        let configuration = try SessionConfiguration(frontendBaseURL: URL(string: "https://post0.example")!,
                                                     apiBaseURL: URL(string: "https://post0.example/api")!)
        return ScheduleClient(configuration: configuration, transport: stub)
    }

    func testEditsUseFullCaptionAndVersionInsteadOfHistoryPreview() async throws {
        let caption = String(repeating: "A", count: 500)
        let transport = ScheduleStub([
            (200, #"{"id":"video-1","integrationId":"ig","version":"v2","content":"\#(caption)","publishTime":\#(Int64(future.timeIntervalSince1970 * 1000))}"#),
            (200, #"{"id":"video-1","action":"save"}"#)
        ])
        let api = try client(transport)
        let record = try row()
        let post = try await api.load(record)
        XCTAssertEqual(post.content, caption)
        let edited = post.date.addingTimeInterval(3600)
        try await api.apply(.save(caption: caption + "!", date: edited), to: post, row: record)
        XCTAssertEqual(transport.requests.map(\.httpMethod), ["GET", "PUT"])
        let put = try XCTUnwrap(transport.requests.last)
        XCTAssertEqual(put.url?.path, "/api/posts/video-1/scheduled")
        let body = try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(put.httpBody)) as? [String: Any])
        XCTAssertEqual(body["version"] as? String, "v2")
        XCTAssertEqual(body["content"] as? String, caption + "!")
        XCTAssertEqual(body["publishTime"] as? Int64, post.publishTime + 3_600_000)
    }

    func testCancellationConflictsDoNotReportSuccess() async throws {
        let transport = ScheduleStub([(409, "{}")])
        let post = ScheduledPost(id: "video-1", integrationId: "ig", content: "Original", publishTime: 0, version: "v1")
        do {
            try await client(transport).apply(.cancel, to: post, row: row())
            XCTFail("The post changed on another device.")
        } catch ScheduleError.stale {}
        let data = try XCTUnwrap(transport.requests.first?.httpBody)
        XCTAssertEqual(try JSONDecoder().decode([String: String].self, from: data), ["version": "v1", "action": "cancel"])
    }

    func testInvalidRequestsRemainLocal() async throws {
        let transport = ScheduleStub([])
        let api = try client(transport)
        var web = try row()
        web.isNativeSchedule = false
        for item in [web, try row(recurring: true), try row(id: "../other")] {
            do {
                _ = try await api.load(item)
                XCTFail("Invalid destination.")
            } catch ScheduleError.stale {}
        }
        let post = ScheduledPost(id: "video-1", integrationId: "ig", content: "Original",
                                 publishTime: Int64(future.timeIntervalSince1970 * 1000), version: "v1")
        XCTAssertThrowsError(try post.changeRequest(.save(caption: "Test", date: future.addingTimeInterval(300)),
                                                   now: future.addingTimeInterval(-30))) { error in
            XCTAssertEqual(error as? ScheduleError, .tooLate)
        }
        XCTAssertThrowsError(try post.changeRequest(.save(caption: "  ", date: future)))
        XCTAssertThrowsError(try post.changeRequest(.save(caption: "Test", date: Date())))
        XCTAssertTrue(transport.requests.isEmpty)
    }
}

@MainActor
private final class ScheduleStub: PublishingTransport {
    var requests: [URLRequest] = []
    var replies: [(Int, String)]
    init(_ replies: [(Int, String)]) { self.replies = replies }
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        requests.append(request)
        guard !replies.isEmpty else { throw URLError(.badServerResponse) }
        let (status, body) = replies.removeFirst()
        return (Data(body.utf8), HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse) {
        throw URLError(.unsupportedURL)
    }
}
