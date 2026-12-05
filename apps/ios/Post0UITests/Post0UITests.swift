import XCTest

final class Post0UITests: XCTestCase {
    func testFixtureLaunchShowsSignedOutShell() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureMode"]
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
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let chooseVideo = app.buttons["chooseVideoButton"]
        XCTAssertTrue(chooseVideo.waitForExistence(timeout: 5))
        XCTAssertTrue(chooseVideo.isHittable)
        let instagram = app.descendants(matching: .any)["accountToggle.fixture-instagram"]
        scrollTo(instagram, in: app)
        XCTAssertTrue(instagram.isHittable)
        XCTAssertEqual(instagram.value as? String, "Not selected")
        instagram.tap()
        let selected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == 'Selected'"), object: instagram)
        XCTAssertEqual(XCTWaiter.wait(for: [selected], timeout: 5), .completed)
        XCTAssertTrue(app.descendants(matching: .any)["accountToggle.fixture-tiktok"].exists)
        XCTAssertTrue(app.buttons["addChannelButton"].exists)
        attachScreenshot(named: "authenticated-composer-top")
        let instagramRow = app.descendants(matching: .any)["channelRow.fixture-instagram"]
        for _ in 0..<4 where !instagramRow.exists { app.swipeUp() }
        XCTAssertTrue(instagramRow.waitForExistence(timeout: 5))
        let postText = app.textViews["postTextField"]
        scrollTo(postText, in: app)
        XCTAssertTrue(postText.isHittable)
        XCTAssertTrue(app.buttons["publishNowButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["publishNowButton"].isEnabled)
        attachScreenshot(named: "authenticated-composer")
    }

    func testPublicationHistoryShowsTerminalAndProcessingStates() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated"]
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
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let channelRow = app.descendants(matching: .any)["channelRow.fixture-tiktok"]
        for _ in 0..<4 where !channelRow.exists { app.swipeUp() }
        XCTAssertTrue(channelRow.waitForExistence(timeout: 5))
        scrollTo(channelRow, in: app)
        attachScreenshot(named: "composer-each-channel")
        channelRow.tap()
        let privacy = app.descendants(matching: .any)["tiktokPrivacyPicker.fixture-tiktok"]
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
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let account = app.descendants(matching: .any)["accountToggle.fixture-tiktok"]
        XCTAssertTrue(account.waitForExistence(timeout: 5))
        account.tap()
        let deselected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == 'Not selected'"), object: account)
        XCTAssertEqual(XCTWaiter.wait(for: [deselected], timeout: 5), .completed)
        for _ in 0..<4 { app.swipeUp() }
        XCTAssertFalse(app.descendants(matching: .any)["channelRow.fixture-tiktok"].exists)
        XCTAssertFalse(app.descendants(matching: .any)["tiktokCreatorIdentity.fixture-tiktok"].exists)
        XCTAssertFalse(app.descendants(matching: .any)["tiktokCommercialDisclosureToggle.fixture-tiktok"].exists)
        XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Interaction and AI controls")).firstMatch.exists)
    }

    func testPinterestChannelAsksForABoard() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        app.buttons["newPostButton"].tap()

        let tiktok = app.descendants(matching: .any)["accountToggle.fixture-tiktok"]
        scrollTo(tiktok, in: app)
        let pinterest = app.descendants(matching: .any)["accountToggle.fixture-pinterest"]
        XCTAssertTrue(pinterest.waitForExistence(timeout: 5))
        for _ in 0..<3 where !pinterest.isHittable { tiktok.swipeLeft() }
        pinterest.tap()
        attachScreenshot(named: "composer-more-platforms")

        let row = app.descendants(matching: .any)["channelRow.fixture-pinterest"]
        for _ in 0..<4 where !row.exists { app.swipeUp() }
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        XCTAssertTrue(row.label.contains("Pin description"))
        attachScreenshot(named: "composer-pinterest-row")
        row.tap()

        let picker = app.descendants(matching: .any)["pinterestBoardPicker.fixture-pinterest"]
        XCTAssertTrue(picker.waitForExistence(timeout: 5))
        picker.tap()
        let recipes = app.buttons["Recipes"]
        XCTAssertTrue(recipes.waitForExistence(timeout: 5))
        recipes.tap()
        XCTAssertTrue(app.descendants(matching: .any)["pinterestTitleField"].exists)
        attachScreenshot(named: "pinterest-settings")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        XCTAssertTrue(row.waitForExistence(timeout: 5))
        XCTAssertTrue(row.label.contains("Board: Recipes"))
    }

    func testTabsMatchWebPhoneNavigation() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()

        let tabs = app.tabBars.firstMatch
        XCTAssertTrue(tabs.waitForExistence(timeout: 5))
        XCTAssertEqual(tabs.buttons.allElementsBoundByIndex.map(\.label), ["Calendar", "Channels", "Account"])
        XCTAssertTrue(app.buttons["newPostButton"].exists)
        attachScreenshot(named: "tab-calendar")

        app.buttons["newPostButton"].tap()
        XCTAssertTrue(app.buttons["chooseVideoButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(tabs.isHittable, "The composer hides the tab bar")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        tabs.buttons["Channels"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["channel.fixture-instagram"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["connectAccountButton"].exists)
        attachScreenshot(named: "tab-channels")

        tabs.buttons["Account"].tap()
        let identity = app.descendants(matching: .any)["accountIdentity"]
        XCTAssertTrue(identity.waitForExistence(timeout: 5))
        XCTAssertTrue(identity.label.contains("studio@example.com"))
        attachScreenshot(named: "tab-account")
        let signOut = app.buttons["signOutButton"]
        scrollTo(signOut, in: app)
        XCTAssertTrue(signOut.exists)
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
