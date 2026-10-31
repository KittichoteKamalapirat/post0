import XCTest
import WebKit
@testable import Postiz

@MainActor
final class SessionTests: XCTestCase {
    private let instant = Date(timeIntervalSince1970: 1_800_000_000)

    private func configuration() throws -> SessionConfiguration {
        try SessionConfiguration(frontendBaseURL: URL(string: "https://app.example.com")!,
                                 apiBaseURL: URL(string: "https://app.example.com/api")!)
    }

    private func cookie(name: String = "auth", domain: String = ".example.com",
                        path: String = "/", secure: Bool = true, expired: Bool = false) -> HTTPCookie {
        HTTPCookie(properties: [
            .name: name, .value: "test-only", .domain: domain, .path: path,
            .secure: secure ? "TRUE" : "FALSE",
            .expires: instant.addingTimeInterval(expired ? -60 : 3600)
        ])!
    }

    func testProductionRejectsHTTPAndURLCredentials() throws {
        for address in ["http://example.com", "https://user:password@example.com", "https://example.com?token=x"] {
            XCTAssertThrowsError(try SessionConfiguration(frontendBaseURL: URL(string: address)!,
                                                         apiBaseURL: URL(string: "https://example.com/api")!))
        }
        XCTAssertNoThrow(try configuration())
    }

    func testDevelopmentAllowsOnlyExplicitLocalhostHTTP() {
        let local = URL(string: "http://localhost:4007")!
        XCTAssertThrowsError(try SessionConfiguration(frontendBaseURL: local, apiBaseURL: local))
        XCTAssertNoThrow(try SessionConfiguration(frontendBaseURL: local, apiBaseURL: local,
                                                 environment: .localhostDevelopment))
        XCTAssertThrowsError(try SessionConfiguration(frontendBaseURL: URL(string: "http://example.com")!,
                                                     apiBaseURL: local, environment: .localhostDevelopment))
    }

    func testAPITrustIncludesPortAndPathBoundary() throws {
        let config = try configuration()
        XCTAssertTrue(config.trustsAPI(URL(string: "https://app.example.com/api/integrations/list")!))
        for address in ["https://app.example.com:444/api", "https://app.example.com/api-other", "https://evil.example/api"] {
            XCTAssertFalse(config.trustsAPI(URL(string: address)!))
        }
    }

    func testProviderAuthorizationURLsSelectPlatformAndReturnToApp() throws {
        let config = try configuration()
        for provider in Provider.allCases {
            let url = try config.providerAuthorizationURL(for: provider)
            XCTAssertEqual(url.path, "/api/integrations/social/\(provider.integrationIdentifier)")
            let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
            XCTAssertEqual(query?.first(where: { $0.name == "redirectUrl" })?.value, "post0://integrations")
            XCTAssertEqual(query?.first(where: { $0.name == "onboarding" })?.value, "true")
        }
    }

    func testCookieDomainPathExpiryAndSecureScope() {
        let valid = URL(string: "https://app.example.com/api/posts")!
        XCTAssertTrue(CookiePolicy.applies(cookie(path: "/api"), to: valid, now: instant))
        XCTAssertFalse(CookiePolicy.applies(cookie(domain: "example.com"), to: valid, now: instant))
        XCTAssertFalse(CookiePolicy.applies(cookie(path: "/api/post"), to: valid, now: instant))
        XCTAssertFalse(CookiePolicy.applies(cookie(expired: true), to: valid, now: instant))
        XCTAssertFalse(CookiePolicy.applies(cookie(), to: URL(string: "http://app.example.com/api")!, now: instant))
        XCTAssertFalse(CookiePolicy.applies(cookie(), to: URL(string: "https://notexample.com/api")!, now: instant))
        XCTAssertTrue(CookiePolicy.applies(cookie(domain: "app.example.com"), to: valid, now: instant))
    }

    func testCallbacksRequireExactSchemeHostAndEmptyPath() throws {
        let config = try configuration()
        XCTAssertTrue(config.acceptsCallback(URL(string: "post0://integrations?added=youtube&msg=ok")!))
        XCTAssertTrue(config.acceptsCallback(URL(string: "post0://auth/callback")!))
        for address in ["foreign://integrations", "post0://other", "post0://integrations/", "post0://auth",
                        "post0://user@integrations", "post0://integrations:99", "post0://integrations#auth", "post0://integrations/%2F"] {
            XCTAssertFalse(config.acceptsCallback(URL(string: address)!))
        }
    }

    func testRestoreUsesAuthoritativeEndpointAndApplicableCookies() async throws {
        let store = MemorySessionCookieStore([cookie(), cookie(name: "showorg"), cookie(name: "other", domain: "other.com")])
        let executor = StubSessionExecutor()
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        try await session.restore()
        XCTAssertEqual(session.state, .authenticated)
        XCTAssertEqual(executor.requests.first?.url?.path, "/api/integrations/list")
        let header = executor.requests.first?.value(forHTTPHeaderField: "Cookie") ?? ""
        XCTAssertTrue(header.contains("auth="))
        XCTAssertTrue(header.contains("showorg="))
        XCTAssertFalse(header.contains("other="))
    }

    func testUnauthorizedFirstLaunchRemainsSignedOut() async throws {
        let executor = StubSessionExecutor()
        executor.status = 403
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        do { try await session.restore(); XCTFail("Expected authentication failure") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        XCTAssertEqual(session.state, .signedOut)
    }

    func testUnauthorizedResponseExpiresAuthenticatedSession() async throws {
        let executor = StubSessionExecutor()
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.restore()
        XCTAssertEqual(session.state, .authenticated)
        executor.status = 403
        do { try await session.restore(); XCTFail("Expected authentication failure") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        XCTAssertEqual(session.state, .expired)
    }

    func testMalformedSuccessfulResponseDoesNotAuthenticate() async throws {
        let executor = StubSessionExecutor()
        executor.body = Data("{}".utf8)
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        do { try await session.restore(); XCTFail("Expected invalid response") }
        catch { XCTAssertEqual(error as? SessionError, .invalidResponse) }
        XCTAssertEqual(session.state, .signedOut)
    }

    func testResponseCookiesPreserveAttributesInSameOwner() async throws {
        let executor = StubSessionExecutor()
        executor.headers = ["Set-Cookie": "auth=test-only; Domain=.example.com; Path=/api; Secure; HttpOnly; Expires=Fri, 01 Jan 2038 00:00:00 GMT"]
        let store = MemorySessionCookieStore()
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        try await session.restore()
        let stored = try XCTUnwrap(store.values.first)
        XCTAssertEqual(stored.name, "auth")
        XCTAssertEqual(stored.domain, ".example.com")
        XCTAssertEqual(stored.path, "/api")
        XCTAssertTrue(stored.isSecure)
        XCTAssertTrue(stored.isHTTPOnly)
        XCTAssertNotNil(stored.expiresDate)
    }

    func testExpiredSetCookieDeletesExistingCookie() async throws {
        let executor = StubSessionExecutor()
        executor.headers = ["Set-Cookie": "auth=; Domain=.example.com; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"]
        let store = MemorySessionCookieStore([cookie()])
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        try await session.restore()
        XCTAssertTrue(store.values.isEmpty)
    }

    func testSignOutClearsPostizScopeAndRejectsLateRestore() async throws {
        let executor = SuspendedSessionExecutor()
        let store = MemorySessionCookieStore([cookie(), cookie(name: "showorg"), cookie(domain: "unrelated.com")])
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        let pending = Task { try await session.restore() }
        await executor.waitForRequest()
        XCTAssertEqual(session.state, .restoring)
        await session.signOut()
        executor.finish()
        do { try await pending.value; XCTFail("Expected obsolete completion") }
        catch { XCTAssertEqual(error as? SessionError, .staleSession) }
        XCTAssertEqual(session.state, .signedOut)
        XCTAssertEqual(store.values.count, 1)
        XCTAssertTrue(store.values.allSatisfy { $0.domain == "unrelated.com" })
    }

    func testForeignRequestsAndCallbacksNeverReachExecutor() async throws {
        let executor = StubSessionExecutor()
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        let accepted = try await session.receiveCallback(URL(string: "post0://evil")!)
        XCTAssertFalse(accepted)
        do { _ = try await session.send(URLRequest(url: URL(string: "https://evil.example/api")!)); XCTFail("Expected rejection") }
        catch { XCTAssertEqual(error as? SessionError, .untrustedURL) }
        XCTAssertTrue(executor.requests.isEmpty)
    }

    func testWebConfigurationsShareOneDataStore() throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let session = PostizSession(configuration: try configuration(), dataStore: store)
        XCTAssertTrue(session.makeWebViewConfiguration().websiteDataStore === store)
        XCTAssertTrue(session.makeWebViewConfiguration().websiteDataStore === store)
    }

    func testPersistentCookieStoreRestoresCookieIntoNewWebKitStore() async throws {
        let config = try configuration()
        let value = cookie(name: "auth-persistence")
        HTTPCookieStorage.shared.deleteCookie(value)
        defer { HTTPCookieStorage.shared.deleteCookie(value) }

        let first = PersistentSessionCookieStore(
            dataStore: .nonPersistent(),
            owns: config.owns
        )
        await first.set(value)

        let restoredWebKitStore = WKWebsiteDataStore.nonPersistent()
        let restored = PersistentSessionCookieStore(
            dataStore: restoredWebKitStore,
            owns: config.owns
        )
        let restoredCookies = await restored.allCookies()
        XCTAssertTrue(restoredCookies.contains { $0.name == value.name })

        let webKitCookies = await restoredWebKitStore.httpCookieStore.allCookies()
        XCTAssertTrue(webKitCookies.contains { $0.name == value.name })
        await restored.delete(value)
    }

    func testFileUploadUsesSameCookieBoundary() async throws {
        let executor = StubSessionExecutor()
        executor.headers = ["Set-Cookie": "showorg=test-only; Domain=.example.com; Path=/; Secure; HttpOnly"]
        let store = MemorySessionCookieStore([cookie()])
        let session = PostizSession(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        var request = URLRequest(url: try configuration().apiURL(path: "media/upload-server"))
        request.httpMethod = "POST"
        _ = try await session.upload(request, fromFile: URL(fileURLWithPath: "/tmp/fixture.multipart"), progress: { _ in })
        XCTAssertTrue(executor.requests.first?.value(forHTTPHeaderField: "Cookie")?.contains("auth=") == true)
        XCTAssertTrue(store.values.contains { $0.name == "showorg" && $0.isHTTPOnly })
    }
}

@MainActor
private final class MemorySessionCookieStore: SessionCookieStore {
    var values: [HTTPCookie]
    init(_ values: [HTTPCookie] = []) { self.values = values }
    func allCookies() async -> [HTTPCookie] { values }
    func set(_ cookie: HTTPCookie) async { await delete(cookie); values.append(cookie) }
    func delete(_ cookie: HTTPCookie) async {
        values.removeAll { $0.name == cookie.name && $0.domain == cookie.domain && $0.path == cookie.path }
    }
}

@MainActor
private final class StubSessionExecutor: SessionHTTPExecutor {
    var requests: [URLRequest] = []
    var status = 200
    var headers: [String: String] = [:]
    var body = Data("{\"integrations\":[]}".utf8)
    func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        requests.append(request)
        return (body, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: headers)!)
    }
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse) {
        try await execute(request)
    }
}

@MainActor
private final class SuspendedSessionExecutor: SessionHTTPExecutor {
    private var continuation: CheckedContinuation<(Data, HTTPURLResponse), Error>?
    private var ready: CheckedContinuation<Void, Never>?
    private var requestURL: URL?
    func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        requestURL = request.url
        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            ready?.resume()
            ready = nil
        }
    }
    func waitForRequest() async {
        if continuation != nil { return }
        await withCheckedContinuation { ready = $0 }
    }
    func finish() {
        continuation?.resume(returning: (
            Data("{\"integrations\":[]}".utf8),
            HTTPURLResponse(url: requestURL!, statusCode: 200, httpVersion: nil,
                            headerFields: ["Set-Cookie": "auth=test-only; Domain=.example.com; Path=/; Secure; HttpOnly"])!
        ))
        continuation = nil
    }
}
