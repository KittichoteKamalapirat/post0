import SwiftUI
import XCTest
@testable import Post0

final class SettingsTests: XCTestCase {
    func testSingleWorkspaceOwnerCanRename() throws {
        var user = SettingsProfile.Identity(id: "u", name: nil, orgId: "o", role: "SUPERADMIN")
        let org = SettingsProfile.Identity(id: "o", name: "Studio")
        func profile() throws -> SettingsProfile {
            try SettingsProfile.matching(ownerScope: "u|o", person: user, organizations: [org])
        }
        XCTAssertTrue(try profile().isOwner)
        XCTAssertTrue(try profile().choices.isEmpty)
        user.role = "ADMIN"
        XCTAssertFalse(try profile().isOwner)
        user.role = "USER"
        XCTAssertFalse(try profile().isOwner)
        XCTAssertFalse(SettingsProfile.validName("   "))
        XCTAssertFalse(SettingsProfile.validName("a\nb"))
        XCTAssertTrue(SettingsProfile.validName(String(repeating: "🌱", count: 40)))
        XCTAssertFalse(SettingsProfile.validName(String(repeating: "🌱", count: 41)))
    }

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

final class TrialReminderTests: XCTestCase {
    func testReminderUsesLastMorningWithAtLeast25HoursLeft() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try XCTUnwrap(TimeZone(identifier: "Asia/Bangkok"))
        let now = try XCTUnwrap(calendar.date(from: DateComponents(year: 2026, month: 12, day: 15)))
        for (hour, day) in [(10, 20), (11, 21), (21, 21)] {
            let end = try XCTUnwrap(calendar.date(from: DateComponents(year: 2026, month: 12, day: 22, hour: hour)))
            let date = try XCTUnwrap(Post0TrialReminder.fireDate(expiration: end, now: now, calendar: calendar))
            XCTAssertEqual(calendar.component(.day, from: date), day)
            XCTAssertEqual(calendar.component(.hour, from: date), 10)
            XCTAssertGreaterThanOrEqual(end.timeIntervalSince(date), 25 * 3600)
        }
    }

    func testLateTrialAndExpiredWindow() {
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        let deadline = now.addingTimeInterval(86400)
        XCTAssertEqual(Post0TrialReminder.fireDate(expiration: deadline.addingTimeInterval(1200), now: now),
                       now.addingTimeInterval(60))
        XCTAssertNil(Post0TrialReminder.fireDate(expiration: deadline.addingTimeInterval(900), now: now))
        XCTAssertNil(Post0TrialReminder.fireDate(expiration: now, now: now))
    }

    func testRemindersAreScopedToMemberAndWorkspace() {
        let first = Post0TrialReminder.identifier(for: BillingIdentity(memberID: "one", workspaceID: "a"))
        XCTAssertNotEqual(first, Post0TrialReminder.identifier(for: BillingIdentity(memberID: "two", workspaceID: "a")))
        XCTAssertNotEqual(first, Post0TrialReminder.identifier(for: BillingIdentity(memberID: "one", workspaceID: "b")))
    }
}

final class AppReviewRequestPolicyTests: XCTestCase {
    private func makeDefaults() -> UserDefaults {
        let name = "AppReviewRequestPolicyTests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defaults.removePersistentDomain(forName: name)
        return defaults
    }

    func testAsksAfterFirstAndThirdSuccessfulPost() {
        let policy = AppReviewRequestPolicy(defaults: makeDefaults())
        XCTAssertEqual((1...6).map { _ in policy.recordSuccessfulPost() }, [true, false, true, false, false, false])
    }

    func testAsksOncePerVersionAndWaitsNinetyDays() {
        let policy = AppReviewRequestPolicy(defaults: makeDefaults())
        let start = Date(timeIntervalSince1970: 1_800_000_000)
        XCTAssertFalse(policy.recordAttempt(now: start, appVersion: ""))
        XCTAssertTrue(policy.recordAttempt(now: start, appVersion: "1.1"))
        XCTAssertFalse(policy.recordAttempt(now: start.addingTimeInterval(200 * 86_400), appVersion: "1.1"))
        XCTAssertFalse(policy.recordAttempt(now: start.addingTimeInterval(30 * 86_400), appVersion: "1.2"))
        XCTAssertTrue(policy.recordAttempt(now: start.addingTimeInterval(91 * 86_400), appVersion: "1.2"))
    }
}
