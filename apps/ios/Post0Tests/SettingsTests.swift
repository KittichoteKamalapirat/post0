import SwiftUI
import XCTest
@testable import Post0

final class SettingsTests: XCTestCase {
    func testSettingsShowOnlyTheActiveUsersWorkspace() throws {
        let person = SettingsProfile.Identity(id: "u-1", name: " Shane ")
        let workspaces = [
            SettingsProfile.Identity(id: "org-1", name: "Private"),
            SettingsProfile.Identity(id: "org-2", name: "Kodoku Tennis")
        ]
        let profile = try SettingsProfile.matching(ownerScope: "u-1|org-2", person: person, organizations: workspaces)
        XCTAssertEqual(profile.activeID, "org-2")
        XCTAssertEqual(profile.choices, workspaces)
        XCTAssertEqual(profile.name, "Shane")
        XCTAssertEqual(profile.workspace, "Kodoku Tennis")
        XCTAssertThrowsError(try SettingsProfile.matching(ownerScope: "u-2|org-2", person: person, organizations: workspaces))
        XCTAssertThrowsError(try SettingsProfile.matching(ownerScope: "u-1|org-3", person: person, organizations: workspaces))
    }

    func testSignedInEmailSurvivesMissingNameAndStaysScopedToAccount() throws {
        let json = #"{"id":"member","name":null,"orgId":"company","email":" creator@example.com ","post0Guest":false}"#
        var person = try JSONDecoder().decode(SettingsProfile.Identity.self, from: Data(json.utf8))
        let organizations = [SettingsProfile.Identity(id: "company", name: "Company")]
        func profile() throws -> SettingsProfile {
            try SettingsProfile.matching(ownerScope: "member|company", person: person, organizations: organizations)
        }
        XCTAssertEqual(try profile().name, "Your account")
        XCTAssertEqual(try profile().email, "creator@example.com")
        person.email = "  "
        XCTAssertNil(try profile().email)
        person.orgId = "other"
        XCTAssertThrowsError(try profile())
        person.orgId = "company"
        person.post0Guest = true
        XCTAssertThrowsError(try profile())
    }

    func testMissingNamesDoNotExposeAccountIdentifiers() throws {
        let person = SettingsProfile.Identity(id: "u-1", name: nil)
        let workspace = SettingsProfile.Identity(id: "org-2", name: " ")
        let profile = try SettingsProfile.matching(ownerScope: "u-1|org-2", person: person, organizations: [workspace])
        XCTAssertEqual(profile, .fallback)
    }

    func testTrialCopyUsesTheActualStorePeriod() {
        XCTAssertEqual(Post0Trial(value: 1, unit: .weekOfYear).durationAdjective, "7-day")
        XCTAssertEqual(Post0Trial(value: 3, unit: .day).durationAdjective, "3-day")
        XCTAssertEqual(Post0Trial(value: 1, unit: .month).durationAdjective, "1-month")
    }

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
