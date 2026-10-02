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

        XCTAssertTrue(app.textViews["postTextField"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["chooseVideoButton"].exists)
        XCTAssertTrue(app.switches["accountToggle.fixture-instagram"].exists)
        XCTAssertTrue(app.switches["accountToggle.fixture-tiktok"].exists)
        XCTAssertTrue(app.buttons["connectAccountButton"].exists)
        XCTAssertTrue(app.buttons["signOutButton"].exists)
        app.swipeUp()
        XCTAssertTrue(app.switches["accountToggle.fixture-youtube"].waitForExistence(timeout: 5))
        app.swipeUp()
        XCTAssertTrue(app.buttons["publishNowButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["publishNowButton"].isEnabled)
        attachScreenshot(named: "authenticated-composer")
    }

    private func attachScreenshot(named name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
