import XCTest

final class PostizUITests: XCTestCase {
    func testPreAuthOfferKeepsFreeFirstPostAndShowsTrialReviewOnlyWhenAvailable() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureMode", "-post0PaywallPreview"]
        app.launch()
        XCTAssertTrue(app.descendants(matching: .any)["post0Paywall"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["post0FreePostButton"].exists)
        XCTAssertTrue(app.buttons["post0Plan.weekly"].exists)
        XCTAssertTrue(app.buttons["post0Plan.monthly"].exists)
        XCTAssertTrue(app.buttons["post0Plan.yearly"].exists)
        attachScreenshot(named: "pre-auth-paywall-preview")
        app.buttons["post0PaywallPrimaryButton"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["post0TrialTimeline"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["post0FreePostButton"].exists)
        attachScreenshot(named: "pre-auth-trial-timeline-preview")
    }

    func testFirstPostRequiresAReadyAccountBeforeContinuing() {
        let empty = XCUIApplication()
        empty.launchArguments = ["-postizFixtureScenario", "onboardingConnectEmpty"]
        empty.launch()
        XCTAssertTrue(empty.descendants(matching: .any)["firstPostConnectScreen"].waitForExistence(timeout: 5))
        XCTAssertFalse(empty.buttons["firstPostPrimaryButton"].isEnabled)
        XCTAssertTrue(empty.buttons["connectInstagramButton"].exists)
        XCTAssertTrue(empty.buttons["connectTikTokButton"].exists)
        XCTAssertTrue(empty.buttons["connectYouTubeButton"].exists)
        XCTAssertFalse(empty.buttons["firstPostConnectAccountsButton"].exists)
        empty.terminate()

        let connected = XCUIApplication()
        connected.launchArguments = ["-postizFixtureScenario", "onboardingWelcome"]
        connected.launch()
        XCTAssertTrue(connected.staticTexts["firstPostWelcomeTitle"].waitForExistence(timeout: 5))
        connected.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(connected.descendants(matching: .any)["firstPostConnectScreen"].waitForExistence(timeout: 5))
        XCTAssertTrue(connected.buttons["firstPostPrimaryButton"].isEnabled)
        connected.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(connected.buttons["onboardingScheduleButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(connected.buttons["onboardingReviewButton"].isEnabled)
    }

    func testFailedFirstPostDoesNotShowSuccessHeading() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureScenario", "onboardingResultFailed"]
        app.launch()
        XCTAssertTrue(app.descendants(matching: .any)["firstPostResultScreen"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Your post needs attention"].exists)
        XCTAssertFalse(app.staticTexts["Your post is on its way"].exists)
        app.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(app.buttons["onboardingScheduleButton"].waitForExistence(timeout: 5))
    }

    func testSettingsCanReplayOnboardingFromWelcome() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.buttons["settingsButton"].waitForExistence(timeout: 5))
        app.buttons["settingsButton"].tap()
        XCTAssertTrue(app.buttons["resetOnboardingButton"].waitForExistence(timeout: 5))
        app.buttons["resetOnboardingButton"].tap()
        XCTAssertTrue(app.staticTexts["firstPostWelcomeTitle"].waitForExistence(timeout: 5))
    }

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
        XCTAssertTrue(app.buttons["settingsButton"].exists)
        attachScreenshot(named: "signed-out-shell")
        app.buttons["settingsButton"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["settingsView"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["resetOnboardingButton"].exists)
        XCTAssertTrue(app.buttons["privacyPolicyLink"].exists)
        XCTAssertTrue(app.buttons["termsOfServiceLink"].exists)
        XCTAssertTrue(app.buttons["helpLink"].exists)
        XCTAssertFalse(app.buttons["signOutButton"].exists)
        attachScreenshot(named: "signed-out-settings")
    }

    func testAuthenticatedFixtureShowsNativeComposerAndAccounts() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.descendants(matching: .any)["publicationHistory"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["newPostButton"].exists)
        XCTAssertTrue(app.buttons["settingsButton"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-scheduled"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-processing"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-published"].exists)
        attachScreenshot(named: "authenticated-history")
        let failedRow = app.descendants(matching: .any)["publicationRow.fixture-failed"]
        scrollTo(failedRow, in: app)
        XCTAssertTrue(failedRow.exists)

        app.buttons["settingsButton"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["settingsView"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["resetOnboardingButton"].exists)
        XCTAssertTrue(app.buttons["signOutButton"].exists)
        attachScreenshot(named: "authenticated-settings")
        app.buttons["settingsDoneButton"].tap()

        for _ in 0..<5 { app.swipeDown() }
        app.buttons["newPostButton"].tap()
        let instagram = app.switches["accountToggle.fixture-instagram"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        XCTAssertTrue(instagram.isHittable)
        let tiktok = app.switches["accountToggle.fixture-tiktok"]
        XCTAssertTrue(tiktok.isHittable)
        XCTAssertFalse(app.buttons["connectAccountButton"].exists)
        XCTAssertEqual(tiktok.value as? String, "0")
        tiktok.coordinate(withNormalizedOffset: CGVector(dx: 0.88, dy: 0.5)).tap()
        let selected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == '1'"), object: tiktok)
        XCTAssertEqual(XCTWaiter.wait(for: [selected], timeout: 5), .completed)
        let youtube = app.switches["accountToggle.fixture-youtube"]
        scrollTo(youtube, in: app)
        XCTAssertTrue(youtube.isHittable)
        let addChannel = app.buttons["addChannelButton"]
        scrollTo(addChannel, in: app)
        XCTAssertTrue(addChannel.isHittable)
        let chooseVideo = app.buttons["chooseVideoButton"]
        scrollTo(chooseVideo, in: app)
        XCTAssertTrue(chooseVideo.isHittable)
        let postText = app.textViews["postTextField"]
        scrollTo(postText, in: app)
        XCTAssertTrue(postText.isHittable)
        XCTAssertTrue(app.buttons["publishNowButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["publishNowButton"].isEnabled)
        attachScreenshot(named: "authenticated-composer")

        app.navigationBars.buttons.element(boundBy: 0).tap()
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-published"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["newPostButton"].exists)
        attachScreenshot(named: "authenticated-history-after-back")
    }

    func testLegacyDarkPreferenceStillShowsLightAuthenticationControls() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureMode", "-post0.appearance", "dark"]
        app.launch()

        XCTAssertTrue(app.buttons["appleSignInButton"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["googleSignInButton"].exists)
        XCTAssertTrue(app.buttons["emailSignInButton"].exists)
        attachScreenshot(named: "signed-out-light-with-legacy-dark-preference")
        app.buttons["settingsButton"].tap()
        XCTAssertTrue(app.buttons["resetOnboardingButton"].waitForExistence(timeout: 5))
        attachScreenshot(named: "settings-light-with-legacy-dark-preference")
    }

    func testSettingsFixtureLaunchesDirectlyIntoSettings() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureMode", "-postizFixtureSettings"]
        app.launch()

        XCTAssertTrue(app.descendants(matching: .any)["settingsView"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["resetOnboardingButton"].exists)
        XCTAssertTrue(app.buttons["privacyPolicyLink"].exists)
        attachScreenshot(named: "signed-out-settings-direct")
    }

    func testLegacyDarkPreferenceStillShowsLightComposer() {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureScenario", "composerPrepared", "-post0.appearance", "dark"]
        app.launch()
        XCTAssertTrue(app.switches["accountToggle.fixture-instagram"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["publishNowButton"].exists)
        attachScreenshot(named: "composer-light-with-legacy-dark-preference")
    }

    func testHistoryFixtureStates() {
        for (scenario, elementID, screenshot) in [
            ("historyEmpty", "publicationHistoryEmpty", "history-empty"),
            ("historyLoading", "publicationHistory", "history-loading"),
            ("historyFailure", "publicationHistory", "history-failure")
        ] {
            let app = launchScenario(scenario)
            XCTAssertTrue(app.descendants(matching: .any)[elementID].waitForExistence(timeout: 5))
            attachScreenshot(named: screenshot)
            app.terminate()
        }
    }

    func testPreparedComposerFixtureScreens() {
        let app = launchScenario("composerPrepared")
        let instagram = app.switches["accountToggle.fixture-instagram"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        XCTAssertTrue(instagram.isHittable)
        attachScreenshot(named: "composer-prepared-top")

        let youtubeAccount = app.switches["accountToggle.fixture-youtube"]
        scrollTo(youtubeAccount, in: app)
        XCTAssertTrue(youtubeAccount.isHittable)
        attachScreenshot(named: "composer-prepared-accounts")

        let selectedVideo = app.descendants(matching: .any)["selectedVideoName"]
        scrollTo(selectedVideo, in: app)
        XCTAssertTrue(selectedVideo.isHittable)
        let postText = app.textViews["postTextField"]
        scrollTo(postText, in: app)
        XCTAssertTrue(postText.isHittable)
        attachScreenshot(named: "composer-prepared-video-text")

        let tiktok = app.switches["tiktokAllowCommentsToggle"]
        scrollTo(tiktok, in: app)
        XCTAssertTrue(tiktok.isHittable)
        attachScreenshot(named: "composer-tiktok-settings")

        let youtube = app.switches["youtubeMadeForKidsToggle"]
        scrollTo(youtube, in: app)
        XCTAssertTrue(youtube.isHittable)
        attachScreenshot(named: "composer-youtube-settings")

        let publish = app.buttons["publishNowButton"]
        scrollTo(publish, in: app)
        XCTAssertTrue(publish.isHittable)
        XCTAssertTrue(publish.isEnabled)
        attachScreenshot(named: "composer-prepared-publish")
    }

    func testUploadingComposerFixtureScreen() {
        let app = launchScenario("composerUploading")
        XCTAssertTrue(app.switches["accountToggle.fixture-instagram"].waitForExistence(timeout: 5))
        let publish = app.buttons["publishNowButton"]
        scrollTo(publish, in: app)
        XCTAssertTrue(publish.isHittable)
        XCTAssertFalse(publish.isEnabled)
        let progress = app.descendants(matching: .any)["composerUploadProgress"]
        scrollTo(progress, in: app)
        XCTAssertTrue(progress.isHittable)
        app.swipeUp()
        attachScreenshot(named: "composer-uploading")
    }

    func testResultsComposerFixtureScreen() {
        let app = launchScenario("composerResults")
        XCTAssertTrue(app.switches["accountToggle.fixture-instagram"].waitForExistence(timeout: 5))
        let result = app.descendants(matching: .any)["destinationResult.fixture-instagram"]
        scrollTo(result, in: app)
        XCTAssertTrue(result.exists)
        app.swipeUp()
        attachScreenshot(named: "composer-results")
    }

    private func launchScenario(_ scenario: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-postizFixtureScenario", scenario]
        app.launch()
        return app
    }

    private func scrollTo(_ element: XCUIElement, in app: XCUIApplication) {
        for _ in 0..<8 {
            if element.isHittable { return }
            app.swipeUp()
        }
    }

    private func attachScreenshot(named name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
