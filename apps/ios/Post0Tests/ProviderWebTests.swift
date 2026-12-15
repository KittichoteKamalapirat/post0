import XCTest
import WebKit
@testable import Post0

@MainActor
final class ProviderWebTests: XCTestCase {
    func testBridgeMessagesRequireTrustedMainFrame() throws {
        let router = ProviderWebRouter(configuration: try configuration())
        XCTAssertTrue(router.trustsBridgeOrigin(scheme: "https", host: "app.example.com", port: 0, isMainFrame: true))
        XCTAssertFalse(router.trustsBridgeOrigin(scheme: "https", host: "evil.example", port: 0, isMainFrame: true))
        XCTAssertFalse(router.trustsBridgeOrigin(scheme: "https", host: "app.example.com", port: 0, isMainFrame: false))
    }

    private func configuration() throws -> SessionConfiguration {
        try SessionConfiguration(frontendBaseURL: URL(string: "https://app.example.com")!,
                                 apiBaseURL: URL(string: "https://app.example.com/api")!)
    }

    func testBuildsExistingFrontendRoutes() throws {
        let router = ProviderWebRouter(configuration: try configuration())
        XCTAssertEqual(try router.page(for: .signIn).url.absoluteString,
                       "https://app.example.com/auth/login")
        XCTAssertEqual(try router.page(for: .connectAccounts).url.absoluteString,
                       "https://app.example.com/provider/add")
        XCTAssertEqual(try router.page(for: .providerSettings(provider: .tiktok, initialPayload: [:])).url.absoluteString,
                       "https://app.example.com/provider/tiktok")
    }

    func testSettingsPayloadIsDeterministicJSONAtDocumentStart() throws {
        let router = ProviderWebRouter(configuration: try configuration())
        let page = try router.page(for: .providerSettings(
            provider: .youtube,
            initialPayload: ["value": .object(["title": .string("Hello")]), "errors": .array([])]
        ))
        XCTAssertEqual(page.initializationScript,
                       "window.__PROVIDER_INIT__ = {\"errors\":[],\"value\":{\"title\":\"Hello\"}};")
    }

    func testCallbackMustMatchFlowAndExactTrustedShape() throws {
        let router = ProviderWebRouter(configuration: try configuration())
        XCTAssertEqual(try router.completion(for: URL(string: "post0://auth/callback")!, flow: .signIn), .signedIn)
        XCTAssertEqual(try router.completion(for: URL(string: "post0://integrations?added=youtube")!,
                                             flow: .connectAccounts), .accountsChanged)
        XCTAssertThrowsError(try router.completion(for: URL(string: "post0://integrations")!, flow: .signIn))
        for address in ["post0://auth/", "post0://auth", "post0://auth/callback/", "post0://auth#token", "post0://other"] {
            XCTAssertThrowsError(try router.completion(for: URL(string: address)!, flow: .signIn))
        }
        XCTAssertNil(try router.completion(for: URL(string: "https://app.example.com/launches")!, flow: .signIn))
    }

    func testSignInEndsWhenFrontendLeavesAuthPages() throws {
        let router = ProviderWebRouter(configuration: try configuration())
        XCTAssertTrue(router.leftSignInPages(URL(string: "https://app.example.com/launches")!, flow: .signIn))
        XCTAssertTrue(router.leftSignInPages(URL(string: "https://app.example.com/")!, flow: .signIn))
        XCTAssertFalse(router.leftSignInPages(URL(string: "https://app.example.com/auth/login")!, flow: .signIn))
        XCTAssertFalse(router.leftSignInPages(URL(string: "https://app.example.com/auth")!, flow: .signIn))
        XCTAssertFalse(router.leftSignInPages(URL(string: "https://evil.example/launches")!, flow: .signIn))
        XCTAssertFalse(router.leftSignInPages(URL(string: "https://app.example.com/launches")!, flow: .connectAccounts))
    }

    func testNavigationAllowsWebAndCompletesOnlyExpectedCallback() throws {
        let router = ProviderWebRouter(configuration: try configuration())
        let signIn = ProviderWebNavigationPolicy(router: router, flow: .signIn)
        XCTAssertEqual(signIn.decision(for: URL(string: "https://accounts.google.com/o/oauth2/auth")!), .allow)
        XCTAssertEqual(signIn.decision(for: URL(string: "about:blank")!), .allow)
        XCTAssertEqual(signIn.decision(for: URL(string: "post0://auth/callback")!), .complete(.signedIn))
        XCTAssertEqual(signIn.decision(for: URL(string: "post0://integrations")!), .fail(.untrustedCallback))
        XCTAssertEqual(signIn.decision(for: URL(string: "file:///tmp/token")!), .fail(.unsupportedNavigation))
        XCTAssertEqual(signIn.decision(for: URL(string: "javascript:alert(1)")!), .fail(.unsupportedNavigation))
    }

    func testHTTPNavigationIsLimitedToConfiguredLocalFrontend() throws {
        let local = URL(string: "http://localhost:4007")!
        let configuration = try SessionConfiguration(frontendBaseURL: local, apiBaseURL: local,
                                                     environment: .localhostDevelopment)
        let policy = ProviderWebNavigationPolicy(router: ProviderWebRouter(configuration: configuration),
                                                 flow: .connectAccounts)
        XCTAssertEqual(policy.decision(for: URL(string: "http://localhost:4007/provider/add")!), .allow)
        XCTAssertEqual(policy.decision(for: URL(string: "http://localhost:4008/provider/add")!),
                       .fail(.unsupportedNavigation))
    }

    func testExternalBridgeAcceptsOnlyMinimalHTTPSMessage() throws {
        let request = try ProviderWebExternalRequest(
            messageBody: "{\"type\":\"open-external\",\"url\":\"https://accounts.google.com/oauth\"}"
        )
        XCTAssertEqual(request.url.absoluteString, "https://accounts.google.com/oauth")
        for body: Any in [
            "{\"type\":\"open-external\",\"url\":\"post0://auth\"}",
            "{\"type\":\"open-external\",\"url\":\"https://user:secret@example.com\"}",
            "{\"type\":\"other\",\"url\":\"https://example.com\"}",
            "{\"type\":\"open-external\",\"url\":\"https://example.com\",\"extra\":true}",
            42
        ] {
            XCTAssertThrowsError(try ProviderWebExternalRequest(messageBody: body))
        }
    }

    func testControllerAcceptsExternalCallbackAndCompletesOnce() throws {
        let controller = ProviderWebController()
        let webView = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        var outcomes: [ProviderWebOutcome] = []
        controller.attach(webView, router: ProviderWebRouter(configuration: try configuration()),
                          flow: .connectAccounts, finish: { outcomes.append($0) })
        XCTAssertTrue(controller.isActive)
        XCTAssertFalse(controller.receive(URL(string: "https://example.com")!))
        XCTAssertTrue(controller.receive(URL(string: "post0://integrations?added=youtube")!))
        controller.cancel()
        XCTAssertFalse(controller.isActive)
        XCTAssertEqual(outcomes, [.completed(.accountsChanged)])
    }

    func testControllerStopForSignOutCancelsOnce() throws {
        let controller = ProviderWebController()
        let webView = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        var outcomes: [ProviderWebOutcome] = []
        controller.attach(webView, router: ProviderWebRouter(configuration: try configuration()),
                          flow: .signIn, finish: { outcomes.append($0) })
        controller.stopForSignOut()
        controller.cancel()
        XCTAssertEqual(outcomes, [.cancelled])
    }
}
