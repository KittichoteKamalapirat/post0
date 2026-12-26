import XCTest
import WebKit
@testable import Post0

@MainActor
final class SessionTests: XCTestCase {
    func testGuestSwitchOfferRequiresContentAndASeparateWorkspace() {
        let member = BillingIdentity(memberID: "existing", workspaceID: "main")
        func offer(_ scope: String? = "guest|original", channels: Bool = false,
                   drafts: Bool = false, posts: Bool = false) -> String? {
            AppModel.previousGuestWorkspace(scope: scope, member: member, hasChannels: channels,
                                           hasDrafts: drafts, hasPosts: posts)
        }
        XCTAssertNil(offer())
        XCTAssertNil(offer(nil, channels: true))
        XCTAssertNil(offer("existing|original", drafts: true))
        XCTAssertNil(offer("guest|main", posts: true))
        XCTAssertEqual(offer(channels: true), "original")
        XCTAssertEqual(offer(drafts: true), "original")
        XCTAssertEqual(offer(posts: true), "original")
    }

    private let instant = Date(timeIntervalSince1970: 1_800_000_000)

    func testBillingIdentityRequiresAuthenticatedUserEvenWhenGuestKeepsSameScope() {
        let scope = "member|workspace"
        for state in [SessionState.guest, .restoring, .signedOut, .expired] {
            XCTAssertNil(state.billingIdentity(for: scope))
        }
        let member = SessionState.authenticated.billingIdentity(for: scope)
        XCTAssertEqual(member?.memberID, "member")
        XCTAssertEqual(member?.customerID, "workspace:workspace")
        XCTAssertEqual(member?.customerID, SessionState.authenticated.billingIdentity(for: "other|workspace")?.customerID)
        XCTAssertNotEqual(member?.customerID, SessionState.authenticated.billingIdentity(for: "member|other")?.customerID)
        for invalid in ["", "|workspace", "member|", "member", "a|b|c"] {
            XCTAssertNil(SessionState.authenticated.billingIdentity(for: invalid))
        }
    }

    func testPlansRequireMatchingMemberAndWorkspace() {
        let identity = BillingIdentity(memberID: "user", workspaceID: "company")
        func verified(_ json: String) -> WorkspacePlan { WorkspacePlan.verified(Data(json.utf8), for: identity) }
        XCTAssertEqual(verified(#"{"id":"user","orgId":"company","workspacePlan":"stripe"}"#), .stripe)
        XCTAssertEqual(verified(#"{"id":"user","orgId":"company","workspacePlan":"apple"}"#), .apple)
        XCTAssertEqual(verified(#"{"id":"user","orgId":"company","workspacePlan":"free"}"#), .free)
        XCTAssertEqual(verified(#"{"id":"user","orgId":"elsewhere","workspacePlan":"apple"}"#), .unavailable)
        XCTAssertEqual(verified(#"{"id":"other","orgId":"company","workspacePlan":"stripe"}"#), .unavailable)
        XCTAssertEqual(verified(#"{"id":"user","orgId":"company","post0Guest":true,"workspacePlan":"free"}"#), .unavailable)
        XCTAssertEqual(verified(#"{"id":"user","orgId":"company"}"#), .unavailable)
        XCTAssertEqual(verified(#"{"id":"user","orgId":"company","workspacePlan":"unknown"}"#), .unavailable)
    }

    func testBillingSwitchAndForegroundRefreshUseServerPlan() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.restore()
        let store = Post0SubscriptionStore.shared
        defer { store.clearIdentity() }
        let a = BillingIdentity(memberID: "user", workspaceID: "a")
        let b = BillingIdentity(memberID: "user", workspaceID: "b")
        executor.body = Data(#"{"id":"user","orgId":"a","workspacePlan":"stripe"}"#.utf8)
        await store.identify(a, session: session)
        XCTAssertEqual(executor.requests.last?.url?.path, "/api/user/self")
        XCTAssertEqual(store.plan(for: a), .stripe)
        XCTAssertFalse(store.canBill(a))
        XCTAssertEqual(store.plan(for: b), .unavailable)
        await store.identify(b, session: session)
        XCTAssertEqual(store.plan(for: a), .unavailable)
        XCTAssertEqual(store.plan(for: b), .unavailable)
        executor.body = Data(#"{"id":"user","orgId":"b","workspacePlan":"apple"}"#.utf8)
        await store.refreshIfIdle(b)
        XCTAssertEqual(store.plan(for: b), .apple)
        XCTAssertFalse(store.canBill(b))
        executor.status = 503
        await store.refreshIfIdle(b)
        XCTAssertEqual(store.plan(for: b), .unavailable)
        XCTAssertFalse(store.canBill(b))
    }

    func testChannelOrderRoundTripRejectsAStaleWorkspace() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.restore()
        let store = ChannelOrderStore(session: session)
        executor.body = Data(#"{"userId":"member","organizationId":"workspace","ids":["b","a"]}"#.utf8)
        store.save(scope: "member|workspace", ids: ["b", "a"]) { XCTFail("Save failed") }
        let received = try await store.load(scope: "member|workspace")
        XCTAssertEqual(received, ["b", "a"])
        let put = try XCTUnwrap(executor.requests.first(where: { $0.httpMethod == "PUT" }))
        XCTAssertEqual(put.url?.path, "/api/integrations/channel-order")
        let payload = try JSONSerialization.jsonObject(with: XCTUnwrap(put.httpBody)) as? [String: Any]
        XCTAssertEqual(payload?["organizationId"] as? String, "workspace")
        XCTAssertEqual(payload?["userId"] as? String, "member")
        XCTAssertEqual(payload?["ids"] as? [String], ["b", "a"])
        do {
            _ = try await store.load(scope: "member|other")
            XCTFail("Should reject a stale workspace")
        } catch SessionError.staleSession {}
    }

    func testHeardFromSendsTheServersValue() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        do {
            try await session.sendHeardFrom(.reddit)
            XCTFail("Should need a session")
        } catch SessionError.authenticationRequired {}
        try await session.restore()
        try await session.sendHeardFrom(.appStore)
        let request = try XCTUnwrap(executor.requests.last)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertEqual(request.url?.path, "/api/user/heard-from")
        let payload = try JSONSerialization.jsonObject(with: XCTUnwrap(request.httpBody)) as? [String: String]
        XCTAssertEqual(payload, ["source": "app_store"])
        XCTAssertEqual(HeardFromSource.allCases.map(\.rawValue), [
            "google", "chatgpt", "claude", "tiktok", "instagram", "youtube", "x", "reddit",
            "app_store", "directory", "friend", "message", "other"
        ])
        executor.status = 500
        do {
            try await session.sendHeardFrom(.other)
            XCTFail("Should report a failure")
        } catch SessionError.invalidResponse {}
    }

    func testPurchaseAndRestoreAreBlockedWithoutAnAccount() async {
        let store = Post0SubscriptionStore.shared
        let purchased = await store.purchase(.monthly, userID: nil)
        XCTAssertFalse(purchased)
        XCTAssertFalse(store.isPurchasing)
        await store.restore(userID: nil)
        XCTAssertFalse(store.isPurchasing)
        XCTAssertFalse(store.canBill(nil))
    }

    func testDeleteAccountChecksScopeAndAcceptsExpectedLogout() async throws {
        let executor = StubSessionExecutor()
        let cookies = MemorySessionCookieStore([cookie()])
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: cookies, now: { self.instant })
        try await session.restore()
        executor.body = Data(#"{"hasSubscription":true,"hasAdditionalMembers":true}"#.utf8)
        let info = try await session.deletionInfo()
        XCTAssertTrue(info.hasSubscription && info.hasAdditionalMembers)
        executor.body = Data(#"{"id":"member","orgId":"company"}"#.utf8)
        do {
            try await session.deleteAccount(expectedScope: "member|other")
            XCTFail("Workspace changed")
        } catch SessionError.staleSession {}
        XCTAssertFalse(executor.requests.contains { $0.httpMethod == "POST" })
        executor.logoutOnDeletion = true
        try await session.deleteAccount(expectedScope: "member|company")
        XCTAssertEqual(executor.requests.last?.httpMethod, "POST")
        XCTAssertEqual(executor.requests.last?.url?.path, "/api/user/delete-account")
        XCTAssertEqual(session.state, .signedOut)
        XCTAssertTrue(cookies.values.isEmpty)
    }

    func testGuestCanDeleteUnlessAccountWasClaimed() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        try await session.beginGuest()
        executor.body = Data(#"{"hasSubscription":false,"hasAdditionalMembers":false}"#.utf8)
        let info = try await session.deletionInfo()
        XCTAssertFalse(info.hasSubscription)
        executor.body = Data(#"{"id":"guest","orgId":"workspace","post0Guest":false}"#.utf8)
        do { try await session.deleteAccount(expectedScope: "guest|workspace"); XCTFail() }
        catch SessionError.staleSession {}
        XCTAssertFalse(executor.requests.contains { $0.url?.lastPathComponent == "delete-account" })
        executor.body = Data(#"{"id":"guest","orgId":"workspace","post0Guest":true}"#.utf8)
        executor.logoutOnDeletion = true
        try await session.deleteAccount(expectedScope: "guest|workspace")
        XCTAssertEqual(executor.requests.last?.url?.path, "/api/user/delete-account")
        XCTAssertEqual(session.state, .signedOut)
    }

    func testMergedDraftRecoveryRequiresCurrentTargetAndScopesSourcesToMember() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        try await session.restore()
        executor.responses["workspace-merges"] = #"{"orgId":"studio","sourceIds":["guest","other"]}"#
        let scopes = try await session.mergedDraftScopes(scope: "member|studio")
        XCTAssertEqual(scopes, ["member|guest", "member|other"])
        do {
            _ = try await session.mergedDraftScopes(scope: "member|stale")
            XCTFail("Changed workspace")
        } catch SessionError.staleSession {}
        executor.status = 404
        let legacy = try await session.mergedDraftScopes(scope: "member|studio")
        XCTAssertTrue(legacy.isEmpty)
        XCTAssertEqual(session.state, .authenticated)
    }

    func testWorkspaceChangesVerifyScopeAndSendExplicitSourceAndTarget() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        try await session.restore()
        executor.responses = [
            "self": #"{"id":"member","orgId":"main"}"#,
            "organizations": #"[{"id":"main"},{"id":"guest"}]"#,
            "workspace-actions": #"{"orgId":"main","deleteBlocked":null,"impact":{"channels":3,"scheduledPosts":1},"mergeSources":[{"id":"guest","name":"My workspace"}]}"#,
            "merge-workspace": #"{"orgId":"main"}"#,
            "delete-workspace": #"{"orgId":"guest"}"#
        ]
        let scope = "member|main"
        do {
            _ = try await session.changeWorkspace(.delete(nil), scope: "other|main")
            XCTFail("Should reject a stale session")
        } catch SessionError.staleSession {}
        XCTAssertFalse(executor.requests.contains { $0.httpMethod == "POST" })
        executor.status = 403
        let restricted = try await session.workspaceActions(scope: scope)
        XCTAssertNotNil(restricted.deleteBlocked)
        XCTAssertTrue(restricted.mergeSources.isEmpty)
        XCTAssertEqual(session.state, .authenticated)
        executor.status = 200
        let options = try await session.workspaceActions(scope: scope)
        let source = try XCTUnwrap(options.mergeSources.first)
        let merged = try await session.changeWorkspace(.merge(source), scope: scope)
        XCTAssertEqual(merged, "main")
        let merge = try XCTUnwrap(executor.requests.last)
        XCTAssertEqual(merge.httpMethod, "POST")
        XCTAssertEqual(try JSONDecoder().decode([String: String].self, from: XCTUnwrap(merge.httpBody)),
                       ["orgId":"main", "sourceId":"guest"])
        let impact = try XCTUnwrap(options.impact)
        XCTAssertEqual(impact.summary, "Post0 will disconnect 3 channels and cancel 1 scheduled post. ")
        let remaining = try await session.changeWorkspace(.delete(impact), scope: scope)
        XCTAssertEqual(remaining, "guest")
        let deletion = try XCTUnwrap(executor.requests.last)
        XCTAssertEqual(deletion.httpMethod, "POST")
        struct Confirmation: Decodable { let orgId: String; let impact: Post0Session.DeletionImpact }
        let confirmation = try JSONDecoder().decode(Confirmation.self, from: XCTUnwrap(deletion.httpBody))
        XCTAssertEqual(confirmation.orgId, "main")
        XCTAssertEqual(confirmation.impact, impact)
    }

    func testAppleDeletionSendsFreshCodeOnlyInRequestBody() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        try await session.restore()
        executor.body = Data(#"{"hasSubscription":false,"hasAdditionalMembers":false,"requiresAppleReauthentication":true}"#.utf8)
        let info = try await session.deletionInfo()
        XCTAssertEqual(info.requiresAppleReauthentication, true)
        executor.body = Data(#"{"id":"member","orgId":"workspace"}"#.utf8)
        try await session.deleteAccount(expectedScope: "member|workspace", apple: .authorizationCode("one-use"))
        let post = try XCTUnwrap(executor.requests.last)
        XCTAssertNil(post.url?.query)
        XCTAssertEqual(try JSONDecoder().decode([String: String].self, from: XCTUnwrap(post.httpBody)),
                       ["appleAuthorizationCode": "one-use"])
    }

    func testRemovalChecksWorkspaceAndTargetsOnlyOneChannel() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        try await session.restore()
        executor.body = Data(#"{"id":"member","orgId":"workspace"}"#.utf8)
        let account = try AccountID("channel")
        do { try await session.removeChannel(account, expectedScope: "member|other"); XCTFail() }
        catch SessionError.staleSession {}
        XCTAssertFalse(executor.requests.contains { $0.httpMethod == "DELETE" })
        try await session.removeChannel(account, expectedScope: "member|workspace")
        let request = try XCTUnwrap(executor.requests.last)
        XCTAssertEqual(request.httpMethod, "DELETE")
        XCTAssertEqual(request.url?.path, "/api/integrations")
        XCTAssertEqual(try JSONDecoder().decode([String: String].self, from: XCTUnwrap(request.httpBody)),
                       ["id": "channel"])
    }

    func testGuestCannotPauseAndMemberCanPauseAndResume() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        let id = try AccountID("account")
        try await session.beginGuest()
        do { try await session.setPaused(true, account: id); XCTFail() }
        catch SessionError.authenticationRequired {}
        XCTAssertEqual(executor.requests.count, 1)
        try await session.restore()
        try await session.setPaused(true, account: id)
        try await session.setPaused(false, account: id)
        XCTAssertEqual(executor.requests.suffix(2).compactMap { $0.url?.path },
                       ["/api/integrations/disable", "/api/integrations/enable"])
        let data = try XCTUnwrap(executor.requests.last?.httpBody)
        XCTAssertEqual(try JSONDecoder().decode([String: String].self, from: data), ["id": "account"])
    }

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

    #if DEBUG
    func testDebugBuildsCanPointAtALocalAPIOrigin() throws {
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "SessionTests.\(UUID())"))
        defaults.set("http://127.0.0.1:4310", forKey: "post0DebugAPIOrigin")
        let config = try AppConfiguration.bundled(defaults: defaults).session
        XCTAssertEqual(config.frontendBaseURL.absoluteString, "http://127.0.0.1:4310")
        XCTAssertEqual(config.apiBaseURL.absoluteString, "http://127.0.0.1:4310/api")
    }

    func testChannelRequestsUseTheSchemeHost() throws {
        let host = "dev.post0.ai"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "SessionTests.\(UUID())"))
        let config = try AppConfiguration.bundled(defaults: defaults).session
        XCTAssertEqual(config.frontendBaseURL.host, host)
        XCTAssertFalse(config.owns(cookie(domain: ".post0.ai")))
        XCTAssertTrue(config.owns(cookie(domain: "dev.post0.ai")))
        for provider in [Provider.facebook, .x, .threads, .linkedin] {
            let url = try config.providerAuthorizationURL(for: provider)
            XCTAssertEqual(url.host, host)
            XCTAssertEqual(url.path, "/api/integrations/social/" + provider.integrationIdentifier)
        }
    }
    #endif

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
        XCTAssertEqual(Set(Provider.allCases.map(\.integrationIdentifier)),
                       ["instagram-standalone", "tiktok", "youtube", "facebook", "threads", "linkedin", "x", "pinterest"])
        for provider in Provider.allCases {
            let url = try config.providerAuthorizationURL(for: provider)
            XCTAssertEqual(url.path, "/api/integrations/social/\(provider.integrationIdentifier)")
            let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
            XCTAssertEqual(query?.first(where: { $0.name == "redirectUrl" })?.value, "post0://integrations")
            XCTAssertEqual(query?.first(where: { $0.name == "onboarding" })?.value, "true")
            let callback = URL(string: "post0://integrations?added=\(provider.integrationIdentifier)&onboarding=true")!
            XCTAssertTrue(config.completesConnection(callback, for: provider))
        }
    }

    func testBillingResponseDoesNotStartOAuthOrExpireGuestAndRetryUsesFreshURL() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.beginGuest()
        executor.status = 402
        executor.body = Data(#"{"url":"https://app.example.com/billing"}"#.utf8)
        do { _ = try await session.startConnection(for: .linkedin); XCTFail("Expected invalid authorization response") }
        catch { XCTAssertEqual(error as? SessionError, .channelAccessDenied) }
        XCTAssertEqual(session.state, .guest)
        executor.status = 200
        executor.body = Data(#"{"url":"https://example.com/authorize?state=fresh"}"#.utf8)
        for provider in [Provider.facebook, .threads, .linkedin, .x] {
            let url = try await session.startConnection(for: provider)
            XCTAssertEqual(url.absoluteString, "https://example.com/authorize?state=fresh")
            XCTAssertEqual(executor.requests.last?.url?.path, "/api/integrations/social/\(provider.integrationIdentifier)")
            XCTAssertEqual(executor.requests.last?.cachePolicy, .reloadIgnoringLocalCacheData)
        }
    }

    func testConnectionRequiresCompletedCallbackForChosenPlatform() throws {
        let config = try configuration()
        for address in ["post0://auth/callback?added=facebook", "post0://integrations?added=threads",
                        "post0://integrations?precondition=true", "post0://integrations?added=facebook&added=x"] {
            XCTAssertFalse(config.completesConnection(URL(string: address)!, for: .facebook))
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

    func testColdStartOnlyRestoresWithAnApplicableAuthCookie() async throws {
        let store = MemorySessionCookieStore([cookie(name: "showorg"), cookie(domain: "other.com"), cookie(expired: true)])
        let session = Post0Session(configuration: try configuration(), executor: StubSessionExecutor(),
                                    cookieStore: store, now: { self.instant })
        let empty = await session.hasSavedSession()
        XCTAssertFalse(empty)
        await store.set(cookie())
        let saved = await session.hasSavedSession()
        XCTAssertTrue(saved)
    }

    func testRestoreUsesAuthoritativeEndpointAndApplicableCookies() async throws {
        let store = MemorySessionCookieStore([cookie(), cookie(name: "showorg"), cookie(name: "other", domain: "other.com")])
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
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
        executor.status = 401
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        do { try await session.restore(); XCTFail("Expected authentication failure") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        XCTAssertEqual(session.state, .signedOut)
    }

    func testUnauthorizedResponseExpiresAuthenticatedSession() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.restore()
        XCTAssertEqual(session.state, .authenticated)
        executor.status = 401
        do { try await session.restore(); XCTFail("Expected authentication failure") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        XCTAssertEqual(session.state, .expired)
    }

    func testLogoutHeaderExpiresAuthenticatedSession() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.restore()
        executor.status = 403
        executor.headers = ["logout": "true"]
        do { try await session.restore(); XCTFail("Expected authentication failure") }
        catch { XCTAssertEqual(error as? SessionError, .authenticationRequired) }
        XCTAssertEqual(session.state, .expired)
    }

    func testAPlainForbiddenResponseKeepsTheSession() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        try await session.restore()
        XCTAssertEqual(session.state, .authenticated)
        executor.status = 403
        do { try await session.restore() } catch {
            XCTAssertNotEqual(error as? SessionError, .authenticationRequired)
        }
        XCTAssertNotEqual(session.state, .expired)
    }

    func testMalformedSuccessfulResponseDoesNotAuthenticate() async throws {
        let executor = StubSessionExecutor()
        executor.body = Data("{}".utf8)
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        do { try await session.restore(); XCTFail("Expected invalid response") }
        catch { XCTAssertEqual(error as? SessionError, .invalidResponse) }
        XCTAssertEqual(session.state, .signedOut)
    }

    func testWorkspaceChangeUsesSessionCookieOnNextChannelRequest() async throws {
        let executor = StubSessionExecutor()
        let session = Post0Session(configuration: try configuration(), executor: executor,
                                    cookieStore: MemorySessionCookieStore([cookie()]), now: { self.instant })
        try await session.restore()
        executor.headers = ["Set-Cookie": "showorg=company; Path=/; Secure; HttpOnly"]
        try await session.selectWorkspace("company")
        let change = try XCTUnwrap(executor.requests.last)
        XCTAssertEqual(change.url?.path, "/api/user/change-org")
        XCTAssertEqual(change.httpMethod, "POST")
        XCTAssertEqual(try JSONDecoder().decode([String: String].self, from: XCTUnwrap(change.httpBody)), ["id": "company"])
        executor.headers = [:]
        try await session.restore()
        let request = try XCTUnwrap(executor.requests.last)
        XCTAssertEqual(request.url?.path, "/api/integrations/list")
        XCTAssertTrue(request.value(forHTTPHeaderField: "Cookie")?.contains("showorg=company") == true)
    }

    func testResponseCookiesPreserveAttributesInSameOwner() async throws {
        let executor = StubSessionExecutor()
        executor.headers = ["Set-Cookie": "auth=test-only; Domain=.example.com; Path=/api; Secure; HttpOnly; Expires=Fri, 01 Jan 2038 00:00:00 GMT"]
        let store = MemorySessionCookieStore()
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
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
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        try await session.restore()
        XCTAssertTrue(store.values.isEmpty)
    }

    func testSignOutClearsPost0ScopeAndRejectsLateRestore() async throws {
        let executor = SuspendedSessionExecutor()
        let store = MemorySessionCookieStore([cookie(), cookie(name: "showorg"), cookie(domain: "unrelated.com")])
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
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
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: MemorySessionCookieStore())
        let accepted = try await session.receiveCallback(URL(string: "post0://evil")!)
        XCTAssertFalse(accepted)
        do { _ = try await session.send(URLRequest(url: URL(string: "https://evil.example/api")!)); XCTFail("Expected rejection") }
        catch { XCTAssertEqual(error as? SessionError, .untrustedURL) }
        XCTAssertTrue(executor.requests.isEmpty)
    }

    func testWebConfigurationsShareOneDataStore() throws {
        let store = WKWebsiteDataStore.nonPersistent()
        let session = Post0Session(configuration: try configuration(), dataStore: store)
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
        let session = Post0Session(configuration: try configuration(), executor: executor, cookieStore: store, now: { self.instant })
        var request = URLRequest(url: try configuration().apiURL(path: "media/upload-server"))
        request.httpMethod = "POST"
        _ = try await session.upload(request, fromFile: URL(fileURLWithPath: "/tmp/fixture.multipart"), progress: { _ in })
        XCTAssertTrue(executor.requests.first?.value(forHTTPHeaderField: "Cookie")?.contains("auth=") == true)
        XCTAssertTrue(store.values.contains { $0.name == "showorg" && $0.isHTTPOnly })
    }
}

@MainActor
final class MemorySessionCookieStore: SessionCookieStore {
    var values: [HTTPCookie]
    init(_ values: [HTTPCookie] = []) { self.values = values }
    func allCookies() async -> [HTTPCookie] { values }
    func set(_ cookie: HTTPCookie) async { await delete(cookie); values.append(cookie) }
    func delete(_ cookie: HTTPCookie) async {
        values.removeAll { $0.name == cookie.name && $0.domain == cookie.domain && $0.path == cookie.path }
    }
}

@MainActor
final class StubSessionExecutor: SessionHTTPExecutor {
    var requests: [URLRequest] = []
    var responses: [String: String] = [:]
    var logoutOnDeletion = false
    var status = 200
    var headers: [String: String] = [:]
    var body = Data("{\"integrations\":[]}".utf8)
    func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        requests.append(request)
        let responseHeaders = logoutOnDeletion && request.url?.lastPathComponent == "delete-account"
            ? ["logout": "true"] : headers
        let result = responses[request.url!.lastPathComponent].map { Data($0.utf8) } ?? body
        return (result, HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: responseHeaders)!)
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
