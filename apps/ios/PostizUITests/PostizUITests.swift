import XCTest

final class PostizUITests: XCTestCase {
    func testFixtureLaunchShowsSignedOutShell() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureMode"]
        app.launch()

        XCTAssertTrue(app.buttons["appleSignInButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["appleSignInButton"].isEnabled)
        XCTAssertTrue(app.buttons["googleSignInButton"].exists)
        XCTAssertFalse(app.buttons["googleSignInButton"].isEnabled)
        XCTAssertTrue(app.buttons["emailSignInButton"].exists)
        XCTAssertFalse(app.buttons["emailSignInButton"].isEnabled)
        XCTAssertTrue(app.staticTexts["fixtureSignedOutTitle"].exists)
        attachScreenshot(named: "signed-out-shell")
    }

    func testAuthenticatedFixtureShowsNativeComposerAndAccounts() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let instagram = app.switches["accountToggle.fixture-instagram"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        XCTAssertTrue(instagram.isHittable)
        XCTAssertEqual(instagram.value as? String, "0")
        instagram.coordinate(withNormalizedOffset: CGVector(dx: 0.88, dy: 0.5)).tap()
        let selected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == '1'"), object: instagram)
        XCTAssertEqual(XCTWaiter.wait(for: [selected], timeout: 5), .completed)
        XCTAssertTrue(app.switches["accountToggle.fixture-tiktok"].exists)
        XCTAssertTrue(app.buttons["addChannelButton"].exists)
        attachScreenshot(named: "authenticated-composer-top")
        let chooseVideo = app.buttons["chooseVideoButton"]
        scrollTo(chooseVideo, in: app)
        XCTAssertTrue(chooseVideo.isHittable)
        let postText = app.textViews["postTextField"]
        scrollTo(postText, in: app)
        XCTAssertTrue(postText.isHittable)
        XCTAssertTrue(app.buttons["publishNowButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["publishNowButton"].isEnabled)
        attachScreenshot(named: "authenticated-composer")
    }

    func testPublicationHistoryShowsTerminalAndProcessingStates() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-processing"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-published"].exists)
        let failed = app.descendants(matching: .any)["publicationRow.fixture-failed"]
        if !failed.exists { app.swipeUp() }
        XCTAssertTrue(failed.waitForExistence(timeout: 5))
        XCTAssertTrue(failed.label.contains("Refresh TikTok settings"))
        attachScreenshot(named: "publication-history")
    }

    func testTikTokComposerUsesCurrentAccountCapabilities() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let privacy = app.descendants(matching: .any)["tiktokPrivacyPicker.fixture-tiktok"]
        for _ in 0..<3 where !privacy.exists {
            app.swipeUp()
        }
        XCTAssertTrue(privacy.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["tiktokCreatorIdentity.fixture-tiktok"].exists)
        XCTAssertTrue(app.staticTexts["tiktokVideoCompatibility.fixture-tiktok"].exists)
        XCTAssertTrue(app.switches["tiktokCommercialDisclosureToggle.fixture-tiktok"].exists)
        let advanced = app.buttons.matching(
            NSPredicate(format: "label CONTAINS %@", "Interaction and AI controls")
        ).firstMatch
        XCTAssertTrue(advanced.exists)
        XCTAssertFalse(app.switches["tiktokAllowCommentsToggle.fixture-tiktok"].exists)
        for _ in 0..<8 {
            if advanced.frame.maxY < app.frame.maxY - 220 { break }
            app.swipeUp()
        }
        XCTAssertTrue(advanced.isHittable)
        advanced.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
        let comments = app.switches["tiktokAllowCommentsToggle.fixture-tiktok"]
        let duet = app.switches["tiktokAllowDuetToggle.fixture-tiktok"]
        let stitch = app.switches["tiktokAllowStitchToggle.fixture-tiktok"]
        scrollTo(comments, in: app)
        XCTAssertTrue(comments.isHittable)
        XCTAssertTrue(comments.isEnabled)
        XCTAssertEqual(comments.value as? String, "0")
        scrollTo(duet, in: app)
        XCTAssertTrue(duet.isHittable)
        XCTAssertFalse(duet.isEnabled)
        XCTAssertEqual(duet.value as? String, "0")
        scrollTo(stitch, in: app)
        XCTAssertTrue(stitch.isHittable)
        XCTAssertFalse(stitch.isEnabled)
        XCTAssertEqual(stitch.value as? String, "0")
        if !app.staticTexts["tiktokPublicUnavailable.fixture-tiktok"].exists {
            app.swipeUp()
        }
        XCTAssertTrue(app.staticTexts["tiktokPublicUnavailable.fixture-tiktok"].waitForExistence(timeout: 5))
        let refresh = app.descendants(matching: .any)["tiktokCapabilitiesRefresh.fixture-tiktok"]
        if !refresh.exists {
            app.swipeUp()
        }
        XCTAssertTrue(refresh.waitForExistence(timeout: 5))
        attachScreenshot(named: "tiktok-capability-settings")
    }

    func testTikTokOptionsDisappearWhenChannelIsDeselected() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let account = app.switches["accountToggle.fixture-tiktok"]
        XCTAssertTrue(account.waitForExistence(timeout: 5))
        account.coordinate(withNormalizedOffset: CGVector(dx: 0.88, dy: 0.5)).tap()
        let deselected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == '0'"), object: account)
        XCTAssertEqual(XCTWaiter.wait(for: [deselected], timeout: 5), .completed)
        XCTAssertFalse(app.descendants(matching: .any)["tiktokCreatorIdentity.fixture-tiktok"].exists)
        XCTAssertFalse(app.descendants(matching: .any)["tiktokCommercialDisclosureToggle.fixture-tiktok"].exists)
        XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Interaction and AI controls")).firstMatch.exists)
    }

    private func attachScreenshot(named name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func scrollTo(_ element: XCUIElement, in app: XCUIApplication) {
        for _ in 0..<8 {
            if element.isHittable { return }
            app.swipeUp()
        }
    }
}
