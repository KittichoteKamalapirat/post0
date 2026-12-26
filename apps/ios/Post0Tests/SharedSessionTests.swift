import XCTest
@testable import Post0

actor MemorySharedSessionStore: SharedSessionStoring {
    private(set) var record: SharedSessionRecord?
    func save(_ record: SharedSessionRecord) { self.record = record }
    func load() -> SharedSessionRecord? { record }
    func delete() { record = nil }
}

@MainActor
final class SharedSessionTests: XCTestCase {
    private let instant = Date(timeIntervalSince1970: 1_800_000_000)

    private func configuration() throws -> SessionConfiguration {
        try SessionConfiguration(frontendBaseURL: URL(string: "https://app.example.com")!,
                                 apiBaseURL: URL(string: "https://app.example.com/api")!)
    }

    private func cookie(_ name: String = "auth", value: String = "test-only", domain: String = ".example.com",
                        expires: Date? = nil) -> HTTPCookie {
        var properties: [HTTPCookiePropertyKey: Any] = [
            .name: name, .value: value, .domain: domain, .path: "/", .secure: "TRUE",
            HTTPCookiePropertyKey("HttpOnly"): "TRUE"
        ]
        if let expires { properties[.expires] = expires }
        return HTTPCookie(properties: properties)!
    }

    private func makeSession(cookies: [HTTPCookie] = [], store: MemorySharedSessionStore,
                             executor: StubSessionExecutor? = nil) throws -> Post0Session {
        Post0Session(configuration: try configuration(), executor: executor ?? StubSessionExecutor(), cookieStore: MemorySessionCookieStore(cookies),
                     sharedSession: store, now: { self.instant })
    }

    func testASignedInSessionIsSharedWithoutForeignOrExpiredCookies() async throws {
        let store = MemorySharedSessionStore()
        let live = try makeSession(cookies: [cookie(), cookie("showorg", value: "w1"), cookie("other", domain: "other.com"),
                                     cookie("stale", expires: instant.addingTimeInterval(-60))], store: store)
        try await live.restore()
        let record = await store.record
        XCTAssertEqual(record?.cookies.map(\.name).sorted(), ["auth", "showorg"])
        XCTAssertEqual(record?.apiBaseURL.absoluteString, "https://app.example.com/api")
        XCTAssertNil(record?.scope)
        XCTAssertTrue(record?.cookies.allSatisfy { $0.isSecure && $0.isHTTPOnly } == true)
    }

    func testTheMemberAndWorkspaceAreSharedOnceTheAppKnowsThem() async throws {
        let store = MemorySharedSessionStore()
        let live = try makeSession(cookies: [cookie()], store: store)
        try await live.restore()
        await live.identify(scope: "member|workspace")
        let scope = await store.record?.scope
        XCTAssertEqual(scope, "member|workspace")
    }

    func testNothingIsSharedWithoutASignedInSessionOrAnAuthCookie() async throws {
        let signedOut = MemorySharedSessionStore()
        try await makeSession(cookies: [cookie()], store: signedOut).identify(scope: "member|workspace")
        let none = await signedOut.record
        XCTAssertNil(none)

        let noAuth = MemorySharedSessionStore()
        let live = try makeSession(cookies: [cookie("showorg")], store: noAuth)
        try await live.restore()
        let missing = await noAuth.record
        XCTAssertNil(missing)
    }

    func testAGuestSessionIsShared() async throws {
        let store = MemorySharedSessionStore()
        let executor = StubSessionExecutor()
        executor.headers = ["Set-Cookie": "auth=guest-test; Domain=.example.com; Path=/; Secure; HttpOnly"]
        let guest = try makeSession(store: store, executor: executor)
        try await guest.beginGuest()
        let record = await store.record
        XCTAssertEqual(record?.cookies.first { $0.name == "auth" }?.value, "guest-test")
    }

    func testRotatedCookiesReplaceTheSharedOnes() async throws {
        let store = MemorySharedSessionStore()
        let executor = StubSessionExecutor()
        let live = try makeSession(cookies: [cookie(value: "first")], store: store, executor: executor)
        try await live.restore()
        executor.headers = ["Set-Cookie": "auth=second; Domain=.example.com; Path=/; Secure; HttpOnly"]
        _ = try await live.send(URLRequest(url: URL(string: "https://app.example.com/api/user/self")!))
        let record = await store.record
        XCTAssertEqual(record?.cookies.filter { $0.name == "auth" }.map(\.value), ["second"])
    }

    func testDuringAWorkspaceChangeTheOldWorkspaceIsNoLongerShared() async throws {
        let store = MemorySharedSessionStore()
        let live = try makeSession(cookies: [cookie()], store: store)
        try await live.restore()
        await live.identify(scope: "member|workspace")
        await live.identify(scope: nil)
        let record = await store.record
        XCTAssertNotNil(record)
        XCTAssertNil(record?.scope)
    }

    func testANewInstallForgetsTheSessionTheKeychainKept() async throws {
        let store = MemorySharedSessionStore()
        await store.save(SharedSessionRecord(configuration: try configuration(), cookies: [cookie()], scope: "member|workspace"))
        await AppModel(configuration: try configuration(), sharedSession: store).start()
        let record = await store.record
        XCTAssertNil(record)
    }

    func testSigningOutRemovesTheSharedSession() async throws {
        let store = MemorySharedSessionStore()
        let live = try makeSession(cookies: [cookie()], store: store)
        try await live.restore()
        await live.identify(scope: "member|workspace")
        await live.signOut()
        let record = await store.record
        XCTAssertNil(record)
        await live.identify(scope: "member|workspace")
        let again = await store.record
        XCTAssertNil(again)
    }

    func testAnExpiredSessionRemovesTheSharedSession() async throws {
        let store = MemorySharedSessionStore()
        let executor = StubSessionExecutor()
        let live = try makeSession(cookies: [cookie()], store: store, executor: executor)
        try await live.restore()
        let before = await store.record
        XCTAssertNotNil(before)
        executor.status = 401
        do { try await live.restore(); XCTFail("Expected the session to expire") } catch {}
        XCTAssertEqual(live.state, .expired)
        let after = await store.record
        XCTAssertNil(after)
    }

    func testAnyRefusedRequestRemovesTheSharedSession() async throws {
        let store = MemorySharedSessionStore()
        let executor = StubSessionExecutor()
        let live = try makeSession(cookies: [cookie()], store: store, executor: executor)
        try await live.restore()
        executor.status = 401
        do { _ = try await live.send(URLRequest(url: URL(string: "https://app.example.com/api/user/self")!)); XCTFail("Expected a refusal") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        let record = await store.record
        XCTAssertNil(record)
    }

    func testTheWorkspaceExpiringRemovesTheSharedSession() async throws {
        let store = MemorySharedSessionStore()
        let live = try makeSession(cookies: [cookie()], store: store)
        try await live.restore()
        await live.expireWorkspaceSession()
        let record = await store.record
        XCTAssertNil(record)
    }

    func testCookiesSurviveTheRecord() throws {
        let original = cookie(expires: instant.addingTimeInterval(3600))
        let restored = try XCTUnwrap(SharedSessionRecord(configuration: configuration(), cookies: [original], scope: nil).httpCookies.first)
        XCTAssertEqual(restored.name, "auth")
        XCTAssertEqual(restored.value, "test-only")
        XCTAssertEqual(restored.domain, ".example.com")
        XCTAssertEqual(restored.path, "/")
        XCTAssertTrue(restored.isSecure)
        XCTAssertTrue(restored.isHTTPOnly)
        XCTAssertEqual(restored.expiresDate?.timeIntervalSince1970 ?? 0, instant.addingTimeInterval(3600).timeIntervalSince1970, accuracy: 1)
    }

    func testKeychainKeepsOneRecordAndForgetsItOnDelete() async throws {
        let group = try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: "Post0KeychainAccessGroup") as? String)
        let store = KeychainSharedSessionStore(accessGroup: group, service: "ai.post0.shared-session.tests." + UUID().uuidString)
        let first = SharedSessionRecord(configuration: try configuration(), cookies: [cookie(value: "one")], scope: "m|w1")
        let second = SharedSessionRecord(configuration: try configuration(), cookies: [cookie(value: "two")], scope: "m|w2")
        let empty = try await store.load()
        XCTAssertNil(empty)
        try await store.save(first)
        try await store.save(second)
        let loaded = try await store.load()
        XCTAssertEqual(loaded, second)
        await store.delete()
        let gone = try await store.load()
        XCTAssertNil(gone)
    }
}

@MainActor
final class SharedSessionTransportTests: XCTestCase {
    private let instant = Date(timeIntervalSince1970: 1_800_000_000)
    private let api = URL(string: "https://app.example.com/api/inspirations")!

    private func transport(executor: StubSessionExecutor, cookies: [HTTPCookie]? = nil) throws -> SharedSessionTransport {
        let configuration = try SessionConfiguration(frontendBaseURL: URL(string: "https://app.example.com")!,
                                                    apiBaseURL: URL(string: "https://app.example.com/api")!)
        func cookie(_ name: String, domain: String = ".example.com", expires: Date? = nil) -> HTTPCookie {
            var properties: [HTTPCookiePropertyKey: Any] = [.name: name, .value: "test-only", .domain: domain, .path: "/", .secure: "TRUE"]
            if let expires { properties[.expires] = expires }
            return HTTPCookie(properties: properties)!
        }
        let all = cookies ?? [cookie("auth"), cookie("showorg"), cookie("other", domain: "other.com"),
                              cookie("stale", expires: instant.addingTimeInterval(-60))]
        return try SharedSessionTransport(record: SharedSessionRecord(configuration: configuration, cookies: all, scope: "m|w"),
                                          executor: executor, now: { self.instant })
    }

    func testRequestsCarryOnlyTheApplicableCookies() async throws {
        let executor = StubSessionExecutor()
        var request = URLRequest(url: api)
        request.setValue("evil=1", forHTTPHeaderField: "Cookie")
        request.setValue("Bearer stolen", forHTTPHeaderField: "Authorization")
        _ = try await transport(executor: executor).send(request)
        let sent = try XCTUnwrap(executor.requests.first)
        let header = sent.value(forHTTPHeaderField: "Cookie") ?? ""
        XCTAssertTrue(header.contains("auth=test-only"))
        XCTAssertTrue(header.contains("showorg=test-only"))
        XCTAssertFalse(header.contains("other="))
        XCTAssertFalse(header.contains("stale="))
        XCTAssertFalse(header.contains("evil"))
        XCTAssertNil(sent.value(forHTTPHeaderField: "Authorization"))
    }

    func testAResponseNeverChangesTheCookiesItSendsNext() async throws {
        let executor = StubSessionExecutor()
        executor.headers = ["Set-Cookie": "auth=hijacked; Domain=.example.com; Path=/; Secure"]
        let shared = try transport(executor: executor)
        _ = try await shared.send(URLRequest(url: api))
        _ = try await shared.send(URLRequest(url: api))
        XCTAssertTrue(executor.requests[1].value(forHTTPHeaderField: "Cookie")?.contains("auth=test-only") == true)
    }

    func testARefusedSessionIsReportedAsSignedOut() async throws {
        let unauthorized = StubSessionExecutor()
        unauthorized.status = 401
        do { _ = try await transport(executor: unauthorized).send(URLRequest(url: api)); XCTFail("Expected a refusal") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        // a plain 403 refuses this request only, the caller reports it
        let forbidden = StubSessionExecutor()
        forbidden.status = 403
        let (_, response) = try await transport(executor: forbidden).send(URLRequest(url: api))
        XCTAssertEqual(response.statusCode, 403)
        let executor = StubSessionExecutor()
        executor.headers = ["logout": "true"]
        do { _ = try await transport(executor: executor).send(URLRequest(url: api)); XCTFail("Expected a refusal") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
    }

    func testOtherHostsNeverReceiveTheSession() async throws {
        let executor = StubSessionExecutor()
        do { _ = try await transport(executor: executor).send(URLRequest(url: URL(string: "https://evil.example/api/inspirations")!)); XCTFail() }
        catch { XCTAssertEqual(error as? SessionError, .untrustedURL) }
        XCTAssertTrue(executor.requests.isEmpty)
    }

    func testAnInsecureOrForeignRecordCannotBecomeATransport() throws {
        func record(_ address: String) throws -> SharedSessionRecord {
            try JSONDecoder().decode(SharedSessionRecord.self, from: Data("""
            {"frontendBaseURL":"\(address)","apiBaseURL":"\(address)/api","cookies":[]}
            """.utf8))
        }
        XCTAssertNoThrow(try SharedSessionTransport(record: record("https://app.example.com")))
        XCTAssertThrowsError(try SharedSessionTransport(record: record("http://app.example.com")))
        XCTAssertThrowsError(try SharedSessionTransport(record: record("https://user:pass@app.example.com")))
    }
}
