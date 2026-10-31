import SwiftUI
import XCTest
@testable import Postiz

final class SettingsTests: XCTestCase {
    func testHelpAndLegalLinksUseFrontendOrigin() throws {
        let configuration = try SessionConfiguration(
            frontendBaseURL: URL(string: "https://app.example.com/nested/base")!,
            apiBaseURL: URL(string: "https://api.example.com/v1")!
        )

        XCTAssertEqual(configuration.privacyPolicyURL.absoluteString, "https://app.example.com/privacy")
        XCTAssertEqual(configuration.termsOfServiceURL.absoluteString, "https://app.example.com/terms")
        XCTAssertEqual(AppConfiguration.supportURL.absoluteString, "mailto:hello@post0.ai")
    }
}
