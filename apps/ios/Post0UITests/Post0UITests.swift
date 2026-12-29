import XCTest

final class Post0UITests: XCTestCase {
    func testPreAuthOfferKeepsFreeFirstPostAndShowsTrialReviewOnlyWhenAvailable() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureMode", "-post0PaywallPreview"]
        app.launch()
        XCTAssertTrue(app.descendants(matching: .any)["post0Paywall"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["post0FreePostButton"].exists)
        XCTAssertFalse(app.buttons["post0Plan.weekly"].exists)
        XCTAssertTrue(app.buttons["post0Plan.monthly"].exists)
        XCTAssertTrue(app.buttons["post0Plan.yearly"].exists)
        XCTAssertTrue(app.staticTexts["Post unlimited videos."].exists)
        attachScreenshot(named: "pre-auth-paywall-preview")
        app.buttons["post0PaywallPrimaryButton"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["post0TrialTimeline"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["post0FreePostButton"].exists)
        XCTAssertTrue(app.staticTexts["Full Pro access. No charge."].exists)
        attachScreenshot(named: "pre-auth-trial-timeline-preview")
    }

    func testTrialReminderCanBeDisabledAndReenabled() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureMode", "-post0PaywallPreview", "-post0TrialPreview"]
        app.launch()
        let toggle = app.switches["trialReminderToggle"].firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        XCTAssertEqual(toggle.value as? String, "1")
        toggle.tap()
        XCTAssertEqual(toggle.value as? String, "0")
        toggle.tap()
        XCTAssertEqual(toggle.value as? String, "1")
    }

    func testOnboardingEndsAfterConnectingOrSkippingChannels() {
        let empty = XCUIApplication()
        empty.launchArguments = ["-post0FixtureScenario", "onboardingConnectEmpty"]
        empty.launch()
        XCTAssertTrue(empty.descendants(matching: .any)["firstPostConnectScreen"].waitForExistence(timeout: 5))
        XCTAssertTrue(empty.buttons["firstPostPrimaryButton"].isEnabled)
        XCTAssertEqual(empty.buttons["firstPostPrimaryButton"].label, "Add channel")
        XCTAssertFalse(empty.buttons["connectInstagramButton"].exists)
        attachScreenshot(named: "ConnectEmpty")
        empty.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(empty.buttons["connectInstagramButton"].waitForExistence(timeout: 5))
        XCTAssertTrue(empty.buttons["connectTikTokButton"].exists)
        XCTAssertTrue(empty.buttons["connectYouTubeButton"].exists)
        for name in ["Facebook", "Threads", "LinkedIn", "X"] {
            XCTAssertTrue(empty.buttons["connect\(name)Button"].exists)
        }
        XCTAssertTrue(empty.buttons["connectPinterestButton"].exists)
        attachScreenshot(named: "channel-picker")
        empty.buttons["closeChannelPicker"].tap()
        XCTAssertTrue(empty.buttons["firstPostPrimaryButton"].waitForExistence(timeout: 5))
        XCTAssertEqual(empty.buttons["firstPostPrimaryButton"].label, "Add channel")
        empty.buttons["skipConnect"].tap()
        XCTAssertTrue(empty.buttons["newPostButton"].waitForExistence(timeout: 5))
        empty.terminate()

        let connected = XCUIApplication()
        connected.launchArguments = ["-post0FixtureScenario", "onboardingWelcome"]
        connected.launch()
        XCTAssertTrue(connected.staticTexts["firstPostWelcomeTitle"].waitForExistence(timeout: 5))
        attachScreenshot(named: "onboardingWelcome")
        connected.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(connected.descendants(matching: .any)["firstPostConnectScreen"].waitForExistence(timeout: 5))
        attachScreenshot(named: "onboardingConnect")
        let first = connected.descendants(matching: .any)["reorderChannel.0"].firstMatch
        let last = connected.descendants(matching: .any)["reorderChannel.2"].firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 5))
        let original = connected.staticTexts["Instagram"].firstMatch.frame.minY
        first.press(forDuration: 0.75, thenDragTo: last)
        XCTAssertGreaterThan(connected.staticTexts["Instagram"].firstMatch.frame.minY, original)
        attachScreenshot(named: "channelsReordered")
        XCTAssertTrue(connected.buttons["addAnotherChannel"].exists)
        XCTAssertEqual(connected.buttons["firstPostPrimaryButton"].label, "Continue")
        XCTAssertTrue(connected.buttons["firstPostPrimaryButton"].isEnabled)
        connected.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(connected.buttons["newPostButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(connected.buttons["skipConnect"].exists)
        attachScreenshot(named: "onboardingFinished")
    }

    func testHeardFromContinuesAfterAnAnswerOrSkip() {
        for button in ["heardFrom.google", "skipHeardFrom"] {
            let app = launchScenario("onboardingHeardFrom")
            XCTAssertTrue(app.staticTexts["firstPostHeardFromScreen"].waitForExistence(timeout: 5))
            attachScreenshot(named: "onboardingHeardFrom")
            app.buttons[button].tap()
            XCTAssertTrue(app.descendants(matching: .any)["firstPostConnectScreen"].waitForExistence(timeout: 5))
            app.terminate()
        }
    }

    func testReturningPostResultsShowStatusAndNextAction() {
        for (scenario, heading, action) in [
            ("postResultSuccess", "Your post is on its way", "Continue"),
            ("postResultPartial", "Some posts failed", "Continue"),
            ("postResultFailed", "Post needs attention", "Edit and retry")
        ] {
            let app = launchScenario(scenario)
            let title = app.staticTexts["firstPostResultScreen"]
            XCTAssertTrue(title.waitForExistence(timeout: 5))
            XCTAssertEqual(title.label, heading)
            XCTAssertEqual(app.buttons["firstPostPrimaryButton"].label, action)
            attachScreenshot(named: scenario)
            app.terminate()
        }
    }

    func testCancelAccountDeletionKeepsSettingsOpen() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Account"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Account"].tap()
        app.buttons["settingsWorkspace"].tap()
        let button = app.buttons["deleteAccountButton"]
        XCTAssertTrue(button.waitForExistence(timeout: 5))
        scrollTo(button, in: app)
        button.tap()
        let alert = app.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 5))
        XCTAssertTrue(alert.buttons["Delete account"].exists)
        alert.buttons["Cancel"].tap()
        XCTAssertTrue(button.exists)
        app.navigationBars.firstMatch.buttons.firstMatch.tap()
        XCTAssertTrue(app.buttons["settingsWorkspace"].waitForExistence(timeout: 5))
    }

    func testGuestCanReachDeleteWithoutRegistering() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureScenario", "onboardingConnectEmpty", "-post0GuestPreview"]
        app.launch()
        XCTAssertTrue(app.buttons["settingsButton"].waitForExistence(timeout: 5))
        app.buttons["settingsButton"].tap()
        let button = app.buttons["deleteAccountButton"]
        XCTAssertTrue(button.waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["signOutButton"].exists)
        scrollTo(button, in: app)
        button.tap()
        let alert = app.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 5))
        XCTAssertTrue(alert.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "guest account")).firstMatch.exists)
        attachScreenshot(named: "guest-delete-confirmation")
        alert.buttons["Cancel"].tap()
        XCTAssertTrue(app.buttons["settingsDoneButton"].waitForExistence(timeout: 5))
    }

    func testUsageOpensSeparatelyFromBilling() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated", "-post0FixtureSettings"]
        app.launch()
        let usage = app.buttons["settingsUsageButton"]
        XCTAssertTrue(usage.waitForExistence(timeout: 5))
        attachScreenshot(named: "settings-compact")
        usage.tap()
        XCTAssertTrue(app.staticTexts["settingsUsageDetail"].waitForExistence(timeout: 3))
        attachScreenshot(named: "settings-usage")
        app.navigationBars.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        let billing = app.buttons["settingsProButton"]
        XCTAssertTrue(billing.waitForExistence(timeout: 3))
        billing.tap()
        XCTAssertTrue(app.buttons["post0Plan.monthly"].waitForExistence(timeout: 5))
    }

    func testSettingsConnections() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated", "-post0FixtureSettings"]
        app.launch()
        let channels = app.buttons["settingsChannels"]
        XCTAssertTrue(channels.waitForExistence(timeout: 6))
        channels.tap()
        XCTAssertTrue(app.buttons["settingsAddChannel"].waitForExistence(timeout: 4))
        attachScreenshot(named: "social-channels")
        app.navigationBars.firstMatch.buttons.firstMatch.tap()
        app.buttons["settingsConnectedApps"].tap()
        XCTAssertFalse(app.buttons["revoke.chat"].exists)
        XCTAssertTrue(app.buttons["client.Codex"].exists)
        app.buttons["client.ChatGPT"].tap()
        let revoke = app.buttons["revoke.chat"]
        XCTAssertTrue(revoke.waitForExistence(timeout: 4))
        XCTAssertTrue(app.staticTexts["My workspace (current)"].exists)
        attachScreenshot(named: "connected-apps")
        revoke.tap()
        let alert = app.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 3))
        attachScreenshot(named: "revoke-confirm")
        alert.buttons["Cancel"].tap()
        XCTAssertTrue(revoke.exists)
        revoke.tap()
        alert.buttons["Revoke"].tap()
        XCTAssertTrue(revoke.waitForNonExistence(timeout: 3))
        XCTAssertTrue(app.buttons["revoke.chat2"].exists)
        app.buttons["client.Claude"].tap()
        XCTAssertTrue(app.buttons["revoke.claude"].exists)
    }

    func testRenameWorkspace() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated", "-post0FixtureSettings"]
        app.launch()
        let workspace = app.buttons["settingsWorkspace"]
        XCTAssertTrue(workspace.waitForExistence(timeout: 6))
        workspace.tap()
        app.buttons["renameWorkspace"].tap()
        let field = app.textFields["workspaceNameField"]
        XCTAssertTrue(field.waitForExistence(timeout: 4))
        let save = app.buttons["workspaceSave"]
        XCTAssertFalse(save.isEnabled)
        field.tap()
        field.typeText(" Studio")
        field.typeText("\n")
        save.tap()
        XCTAssertTrue(field.waitForNonExistence(timeout: 4))
        app.navigationBars.firstMatch.buttons.firstMatch.tap()
        XCTAssertTrue(app.staticTexts["My workspace Studio"].waitForExistence(timeout: 4))
    }

    func testWorkspacePickerShowsOtherMemberships() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Account"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Account"].tap()
        let workspace = app.buttons["settingsWorkspace"]
        XCTAssertTrue(workspace.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["shane.creator@example.com"].exists)
        attachScreenshot(named: "settings-email")
        workspace.tap()
        let picker = app.buttons["settingsWorkspacePicker"]
        XCTAssertTrue(picker.waitForExistence(timeout: 5))
        attachScreenshot(named: "workspace-details")
        picker.tap()
        XCTAssertTrue(app.buttons["workspaceChoice.company"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["workspaceChoice.personal"].isSelected)
        attachScreenshot(named: "workspace-picker")
    }

    func testSettingsCanReplayOnboardingFromWelcome() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()
        XCTAssertTrue(app.tabBars.buttons["Account"].waitForExistence(timeout: 5))
        app.tabBars.buttons["Account"].tap()
        XCTAssertTrue(app.buttons["resetOnboardingButton"].waitForExistence(timeout: 5))
        scrollTo(app.buttons["resetOnboardingButton"], in: app)
        app.buttons["resetOnboardingButton"].tap()
        XCTAssertTrue(app.staticTexts["firstPostWelcomeTitle"].waitForExistence(timeout: 5))
    }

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
        app.launchArguments = ["-post0FixtureAuthenticated"]
        app.launch()

        XCTAssertTrue(app.descendants(matching: .any)["publicationHistory"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["newPostButton"].exists)
        XCTAssertTrue(app.tabBars.buttons["Account"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-scheduled"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-processing"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-published"].exists)
        attachScreenshot(named: "authenticated-history")
        let failedRow = app.descendants(matching: .any)["publicationRow.fixture-failed"]
        scrollTo(failedRow, in: app)
        XCTAssertTrue(failedRow.exists)

        app.tabBars.buttons["Account"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["settingsView"].waitForExistence(timeout: 5))
        attachScreenshot(named: "Settings")
        XCTAssertTrue(app.buttons["resetOnboardingButton"].exists)
        scrollTo(app.buttons["signOutButton"], in: app)
        XCTAssertTrue(app.buttons["signOutButton"].exists)
        attachScreenshot(named: "authenticated-settings")
        XCTAssertFalse(app.buttons["settingsDoneButton"].exists)
        app.tabBars.buttons["Posts"].tap()

        for _ in 0..<5 { app.swipeDown() }
        app.buttons["newPostButton"].tap()
        XCTAssertTrue(app.buttons["chooseVideoButton"].waitForExistence(timeout: 5))
        attachScreenshot(named: "authenticated-composer")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Discard changes"].exists)
        app.buttons["newPostButton"].tap()
        XCTAssertTrue(app.buttons["chooseVideoButton"].waitForExistence(timeout: 5))
        let chooseVideo = app.buttons["chooseVideoButton"]
        scrollTo(chooseVideo, in: app)
        XCTAssertTrue(chooseVideo.isHittable)
        let postText = app.textViews["postTextField"]
        scrollTo(postText, in: app)
        XCTAssertTrue(postText.isHittable)
        let instagram = app.switches["accountToggle.fixture-instagram"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        scrollTo(instagram, in: app)
        XCTAssertTrue(instagram.isHittable)
        let tiktok = app.switches["accountToggle.fixture-tiktok"]
        scrollTo(tiktok, in: app)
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
        XCTAssertTrue(app.buttons["publishNowButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["publishNowButton"].isEnabled)


        app.buttons["composerBackButton"].tap()
        XCTAssertTrue(app.buttons["Discard changes"].waitForExistence(timeout: 3))
        app.buttons["Keep editing"].tap()
        XCTAssertEqual(tiktok.value as? String, "1")
        app.buttons["composerBackButton"].tap()
        app.buttons["Discard changes"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-published"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["newPostButton"].exists)
        attachScreenshot(named: "authenticated-history-after-back")
    }

    func testLegacyDarkPreferenceStillShowsLightAuthenticationControls() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureMode", "-post0.appearance", "dark"]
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
        app.launchArguments = ["-post0FixtureMode", "-post0FixtureSettings"]
        app.launch()

        XCTAssertTrue(app.descendants(matching: .any)["settingsView"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["resetOnboardingButton"].exists)
        XCTAssertTrue(app.buttons["privacyPolicyLink"].exists)
        attachScreenshot(named: "signed-out-settings-direct")
    }

    func testLegacyDarkPreferenceStillShowsLightComposer() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureScenario", "composerPrepared", "-post0.appearance", "dark"]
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

    func testReorderPublishChannelsPreservesSelection() {
        let app = launchScenario("composerPrepared")
        let instagram = app.switches["accountToggle.fixture-instagram"]
        let youtube = app.switches["accountToggle.fixture-youtube"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        app.swipeUp()
        let first = instagram.frame.minX < youtube.frame.minX ? instagram : youtube
        let last = instagram.frame.minX < youtube.frame.minX ? youtube : instagram
        if first.value as? String == last.value as? String { last.tap() }
        XCTAssertTrue(first.isHittable && last.isHittable)
        let before = first.value as? String
        attachScreenshot(named: "channel-grid")
        first.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
            .press(forDuration: 0.8, thenDragTo: last.coordinate(withNormalizedOffset: CGVector(dx: 0.86, dy: 0.4)),
                   withVelocity: .slow, thenHoldForDuration: 0.5)
        let moved = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            first.frame.midX > last.frame.midX
        }, object: first)
        XCTAssertEqual(XCTWaiter.wait(for: [moved], timeout: 4), .completed)
        attachScreenshot(named: "reordered-grid")
        XCTAssertGreaterThan(first.frame.midX, last.frame.midX)
        XCTAssertEqual(first.value as? String, before)
    }

    func testPreparedComposerFixtureScreens() {
        let app = launchScenario("composerPrepared")
        XCTAssertTrue(app.textViews["postTextField"].waitForExistence(timeout: 5))
        let selectedVideo = app.descendants(matching: .any)["selectedVideoName"]
        scrollTo(selectedVideo, in: app)
        XCTAssertTrue(selectedVideo.isHittable)
        let postText = app.textViews["postTextField"]
        scrollTo(postText, in: app)
        XCTAssertTrue(postText.isHittable)
        attachScreenshot(named: "composer-prepared-video-text")

        let instagram = app.switches["accountToggle.fixture-instagram"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        scrollTo(instagram, in: app)
        XCTAssertTrue(instagram.isHittable)
        attachScreenshot(named: "composer-prepared-top")

        let youtubeAccount = app.switches["accountToggle.fixture-youtube"]
        scrollTo(youtubeAccount, in: app)
        XCTAssertTrue(youtubeAccount.isHittable)
        attachScreenshot(named: "composer-prepared-accounts")

        scrollTo(app.buttons["tiktokOptionsButton"], in: app)
        app.buttons["tiktokOptionsButton"].tap()
        let tiktok = app.switches["tiktokAllowCommentsToggle"]
        scrollTo(tiktok, in: app)
        XCTAssertTrue(tiktok.isHittable)
        attachScreenshot(named: "composer-tiktok-settings")

        scrollTo(app.buttons["youtubeOptionsButton"], in: app)
        app.buttons["youtubeOptionsButton"].tap()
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
        XCTAssertTrue(app.descendants(matching: .any)["composerUploadProgress"].waitForExistence(timeout: 5))
        let publish = app.buttons["publishNowButton"]
        scrollTo(publish, in: app)
        XCTAssertTrue(publish.isHittable)
        XCTAssertFalse(publish.isEnabled)
        let progress = app.descendants(matching: .any)["composerUploadProgress"]
        scrollTo(progress, in: app)
        XCTAssertTrue(progress.isHittable)
        attachScreenshot(named: "composer-uploading")
        let instagram = app.switches["accountToggle.fixture-instagram"]
        scrollTo(instagram, in: app)
        XCTAssertTrue(instagram.exists)
        XCTAssertFalse(instagram.isEnabled)
    }

    func testResultsComposerFixtureScreen() {
        let app = launchScenario("composerResults")
        XCTAssertTrue(app.descendants(matching: .any)["destinationResult.fixture-instagram"].waitForExistence(timeout: 5))
        let result = app.descendants(matching: .any)["destinationResult.fixture-instagram"]
        scrollTo(result, in: app)
        XCTAssertTrue(result.exists)
        attachScreenshot(named: "composer-results")
        let retry = app.buttons["retryDestination.fixture-youtube"]
        scrollTo(retry, in: app)
        retry.tap()
        let instagram = app.switches["accountToggle.fixture-instagram"]
        XCTAssertTrue(instagram.waitForExistence(timeout: 5))
        XCTAssertEqual(instagram.value as? String, "0")
        XCTAssertEqual(app.switches["accountToggle.fixture-tiktok"].value as? String, "0")
        XCTAssertEqual(app.switches["accountToggle.fixture-youtube"].value as? String, "1")
    }

    func testPublishedLinksAndDetails() {
        let app = launchScenario("historyPublished")
        let filter = app.buttons["postsFilter.Published"]
        XCTAssertTrue(filter.waitForExistence(timeout: 5))
        filter.tap()
        for name in ["instagram", "tiktok", "youtube"] {
            let link = app.descendants(matching: .any)["openPublished.fixture-live-\(name)"]
            XCTAssertTrue(link.waitForExistence(timeout: 4))
            XCTAssertTrue(link.isHittable)
        }
        attachScreenshot(named: "published-list")
        for name in ["instagram", "tiktok", "youtube", "facebook", "threads", "linkedin", "x"] {
            let row = app.buttons["publicationRow.fixture-live-\(name)"]
            let shortcut = app.descendants(matching: .any)["openPublished.fixture-live-\(name)"]
            scrollTo(shortcut, in: app)
            XCTAssertTrue(shortcut.isHittable, name)
            XCTAssertTrue(row.isHittable, name)
            row.tap()
            let link = app.descendants(matching: .any)["openPublishedDetail"]
            XCTAssertTrue(link.waitForExistence(timeout: 4))
            XCTAssertTrue(link.isHittable)
            XCTAssertTrue(link.label.lowercased().contains(name))
            attachScreenshot(named: "published-\(name)")
            app.buttons["Done"].tap()
        }
    }

    func testGuestOnboardingScreens() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureMode", "-post0WelcomePreview"]
        app.launch()
        XCTAssertTrue(app.staticTexts["firstPostWelcomeTitle"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["firstPostPrimaryButton"].isHittable)
        let signIn = app.buttons["welcomeSignInButton"]
        XCTAssertTrue(signIn.isHittable)
        XCTAssertGreaterThan(signIn.frame.minY, app.buttons["firstPostPrimaryButton"].frame.maxY)
        attachScreenshot(named: "guest-welcome")
        signIn.tap()
        XCTAssertTrue(app.buttons["appleSignInButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["post0PaywallPrimaryButton"].exists)
        XCTAssertEqual(app.staticTexts["fixtureSignedOutTitle"].label, "Welcome back.")
        app.buttons["signInBack"].tap()
        XCTAssertTrue(signIn.waitForExistence(timeout: 5))
    }

    func testTabsMatchTheWebsitePhoneBar() {
        let app = launchScenario("historyLoaded")
        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 8))
        XCTAssertEqual(app.tabBars.buttons.allElementsBoundByIndex.map(\.label), ["Posts", "Ideas", "Grow", "Account"])
        attachScreenshot(named: "tab-posts")

        app.tabBars.buttons["Ideas"].tap()
        XCTAssertTrue(app.staticTexts["Inspiration"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["saveLinkButton"].exists)
        attachScreenshot(named: "tab-ideas")

        app.tabBars.buttons["Grow"].tap()
        XCTAssertTrue(app.staticTexts["Analytics"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["newPostButton"].exists)
        attachScreenshot(named: "tab-grow")

        app.tabBars.buttons["Account"].tap()
        XCTAssertTrue(app.buttons["settingsChannels"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["newPostButton"].exists)
        XCTAssertFalse(app.buttons["settingsDoneButton"].exists)
        attachScreenshot(named: "tab-account")

        // A page opened inside Account goes back to Account.
        app.buttons["settingsChannels"].tap()
        XCTAssertTrue(app.buttons["settingsAddChannel"].waitForExistence(timeout: 5))
        attachScreenshot(named: "tab-account-channels")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        XCTAssertTrue(app.buttons["settingsChannels"].waitForExistence(timeout: 5))

        // The composer covers the tabs and goes back to the page it was opened from, also after a visit to Account.
        for tab in ["Posts", "Grow"] {
            app.tabBars.buttons[tab].tap()
            XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
            app.buttons["newPostButton"].tap()
            XCTAssertTrue(app.buttons["chooseVideoButton"].waitForExistence(timeout: 5))
            XCTAssertFalse(app.tabBars.buttons["Account"].isHittable)
            attachScreenshot(named: "composer-from-\(tab)")
            app.navigationBars.buttons.element(boundBy: 0).tap()
            XCTAssertTrue(app.tabBars.buttons[tab].waitForExistence(timeout: 5))
            XCTAssertTrue(app.tabBars.buttons[tab].isSelected)
        }
    }

    func testCalendarOpensDayAgenda() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureScenario", "historyLoaded", "-post0CalendarFirst"]
        app.launch()
        let day = app.buttons["calendarDay.7"]
        XCTAssertTrue(day.waitForExistence(timeout: 5))
        let filter = app.buttons["filterChannels"]
        XCTAssertTrue(filter.exists)
        XCTAssertFalse(app.buttons["settingsButton"].exists)
        XCTAssertGreaterThan(app.buttons["newPostButton"].frame.midX, app.frame.midX)
        XCTAssertFalse(app.buttons["All channels"].exists)
        filter.tap()
        let all = app.buttons["All channels"]
        XCTAssertTrue(all.waitForExistence(timeout: 4))
        app.buttons["filterChannel.fixture-instagram"].tap()
        XCTAssertTrue(all.waitForNonExistence(timeout: 4))
        let clear = app.buttons["Clear channel filter"]
        XCTAssertTrue(clear.waitForExistence(timeout: 4))
        app.buttons["postsListButton"].tap()
        XCTAssertTrue(clear.exists)
        clear.tap()
        XCTAssertFalse(clear.exists)
        app.buttons["postsCalendarButton"].tap()
        attachScreenshot(named: "workspace-calendar")
        day.tap()
        XCTAssertTrue(app.buttons["calendarBackToMonth"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.descendants(matching: .any)["publicationRow.fixture-grid-3"].exists)
        attachScreenshot(named: "calendar-agenda")
        app.buttons["calendarBackToMonth"].tap()
        XCTAssertTrue(day.waitForExistence(timeout: 5))
    }

    func testCalendarWeekView() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureScenario", "historyLoaded", "-post0CalendarFirst"]
        app.launch()
        let week = app.buttons["Week"]
        XCTAssertTrue(week.waitForExistence(timeout: 5))
        week.tap()
        XCTAssertTrue(app.descendants(matching: .any)["publicationWeek"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["calendarDay.7"].exists)
        XCTAssertEqual(app.buttons["nextMonthButton"].label, "Next week")
        attachScreenshot(named: "calendar-week")
        app.buttons["nextMonthButton"].tap()
        app.buttons["calendarTodayButton"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["publicationWeek"].exists)
        app.buttons["Month"].tap()
        XCTAssertTrue(app.buttons["calendarDay.7"].waitForExistence(timeout: 5))
    }

    func testCalendarAndScheduledPost() {
        let app = launchScenario("historyLoaded")
        let calendar = app.buttons["postsCalendarButton"]
        XCTAssertTrue(calendar.waitForExistence(timeout: 5))
        attachScreenshot(named: "workspace-list")
        calendar.tap()
        XCTAssertTrue(app.buttons["nextMonthButton"].waitForExistence(timeout: 5))
        let gregorian = Calendar(identifier: .gregorian)
        let start = gregorian.dateInterval(of: .month, for: Date())!.start
        let next = gregorian.date(byAdding: .month, value: 1, to: start)!
        let pill = app.buttons["calendarPill.\(gregorian.component(.year, from: next)).\(gregorian.component(.month, from: next))"]
        XCTAssertTrue(pill.waitForExistence(timeout: 5) && pill.isHittable)
        pill.tap()
        XCTAssertTrue(pill.isSelected)
        app.buttons["calendarTodayButton"].tap()
        XCTAssertFalse(pill.isSelected)
        app.buttons["nextMonthButton"].tap()
        XCTAssertTrue(pill.isSelected)
        app.buttons["previousMonthButton"].tap()
        app.buttons["postsListButton"].tap()
        app.buttons["postsFilter.Scheduled"].tap()
        let scheduled = app.buttons["publicationRow.fixture-scheduled"]
        XCTAssertTrue(scheduled.waitForExistence(timeout: 5))
        scheduled.tap()
        let caption = app.descendants(matching: .any)["scheduledCaption"]
        XCTAssertTrue(caption.waitForExistence(timeout: 5))
        attachScreenshot(named: "workspace-edit")
        caption.tap()
        caption.typeText(" updated")
        app.buttons["saveScheduledPost"].tap()
        XCTAssertTrue(scheduled.waitForExistence(timeout: 5))
        let edited = app.buttons.matching(NSPredicate(format: "identifier == %@ AND label CONTAINS %@", "publicationRow.fixture-scheduled", "updated")).firstMatch
        XCTAssertTrue(edited.waitForExistence(timeout: 5))
        edited.tap()
        app.buttons["cancelScheduledPost"].tap()
        app.buttons["Delete post"].firstMatch.tap()
        XCTAssertTrue(app.descendants(matching: .any)["publicationHistoryEmpty"].waitForExistence(timeout: 5))
    }

    func testEditCoverAndReplaceMedia() {
        let app = launchScenario("composerPrepared")
        let edit = app.buttons["editCover"]
        XCTAssertTrue(edit.waitForExistence(timeout: 5))
        edit.tap()
        let slider = app.sliders.firstMatch
        XCTAssertTrue(slider.waitForExistence(timeout: 5))
        attachScreenshot(named: "edit-cover")
        slider.adjust(toNormalizedSliderPosition: 0.5)
        let done = app.buttons["saveCover"]
        XCTAssertTrue(done.wait(for: \.isEnabled, toEqual: true, timeout: 5))
        done.tap()
        XCTAssertTrue(edit.waitForExistence(timeout: 4))
        edit.tap()
        app.buttons["Remove custom cover"].tap()
        app.buttons["replaceMedia"].tap()
        XCTAssertTrue(app.buttons["Choose photos"].waitForExistence(timeout: 3))
        attachScreenshot(named: "replace-media")
        app.buttons["cancelReplacement"].tap()
        XCTAssertTrue(edit.waitForExistence(timeout: 4))
    }

    func testReviewAndScheduleAfterOnboarding() {
        let app = launchScenario("composerPrepared")
        let schedule = app.buttons["schedulePostButton"]
        XCTAssertTrue(schedule.waitForExistence(timeout: 5))
        attachScreenshot(named: "workspace-composer")
        schedule.tap()
        XCTAssertTrue(app.staticTexts["firstPostScheduleScreen"].waitForExistence(timeout: 5))
        app.buttons["firstPostPrimaryButton"].tap()
        XCTAssertTrue(app.staticTexts["Ready to schedule?"].waitForExistence(timeout: 5))
        attachScreenshot(named: "workspace-review")
        app.buttons["Edit post"].tap()
        app.buttons["publishNowButton"].tap()
        XCTAssertTrue(app.staticTexts["Ready to share?"].waitForExistence(timeout: 5))
    }

    func testPhotoCarouselDraft() {
        let app = launchScenario("composerPhotos")
        XCTAssertTrue(app.staticTexts["photoCount"].waitForExistence(timeout: 5))
        attachScreenshot(named: "photo-count")
        let youtube = app.switches["accountToggle.fixture-youtube"]
        XCTAssertTrue(youtube.waitForExistence(timeout: 5))
        XCTAssertFalse(youtube.isEnabled)
        let secondPhoto = app.buttons["photoMenu.1"]
        scrollTo(secondPhoto, in: app)
        XCTAssertTrue(secondPhoto.isHittable)
        secondPhoto.tap()
        app.buttons["Make cover"].tap()
        app.buttons["saveDraftButton"].tap()
        let draft = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'draftRow.'")).firstMatch
        XCTAssertTrue(draft.waitForExistence(timeout: 5))
        attachScreenshot(named: "workspace-drafts")
        draft.tap()
        XCTAssertTrue(app.buttons["publishNowButton"].waitForExistence(timeout: 5))
        scrollTo(secondPhoto, in: app)
        XCTAssertTrue(secondPhoto.isHittable)
        attachScreenshot(named: "workspace-carousel")
        let counter = app.staticTexts["1 / 2"]
        XCTAssertTrue(counter.waitForExistence(timeout: 5))
        let preview = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.23))
        preview.press(forDuration: 0.08, thenDragTo: preview.withOffset(CGVector(dx: -160, dy: 0)))
        XCTAssertTrue(app.staticTexts["2 / 2"].waitForExistence(timeout: 3))
        attachScreenshot(named: "carousel-landscape")
        preview.withOffset(CGVector(dx: -145, dy: 0)).press(forDuration: 0.08, thenDragTo: preview.withOffset(CGVector(dx: 155, dy: 0)))
        XCTAssertTrue(counter.waitForExistence(timeout: 3))
        // The portrait cover is too tall for an Instagram feed post.
        let instagram = app.switches["accountToggle.fixture-instagram"]
        app.swipeUp()
        XCTAssertTrue(app.staticTexts["composerValidation"].label.contains("Instagram"))
        XCTAssertFalse(app.buttons["publishNowButton"].isEnabled)
        instagram.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)).tap()
        XCTAssertEqual(instagram.value as? String, "0")
        XCTAssertTrue(app.buttons["publishNowButton"].isEnabled)
        app.buttons["publishNowButton"].tap()
        XCTAssertTrue(app.staticTexts["Ready to share?"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["2 photos"].exists)
        attachScreenshot(named: "workspace-photos-review")
    }

    func testSaveAndReopenDraft() {
        let app = launchScenario("composerBlank")
        let caption = app.textViews["postTextField"]
        XCTAssertTrue(caption.waitForExistence(timeout: 5))
        scrollTo(caption, in: app)
        caption.tap()
        let text = "Friday practice"
        caption.typeText(text)
        XCTAssertEqual(caption.value as? String, text)
        attachScreenshot(named: "caption-during-input")
        app.buttons["saveDraftButton"].tap()
        let draft = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'draftRow.'")).firstMatch
        XCTAssertTrue(draft.waitForExistence(timeout: 5))
        draft.tap()
        XCTAssertTrue(caption.waitForExistence(timeout: 5))
        XCTAssertEqual(caption.value as? String, text)
    }

    func testInspirationTabFiltersSavedVideos() {
        let app = openInspiration("inspirationLoaded")
        XCTAssertFalse(app.buttons["newPostButton"].exists)
        XCTAssertTrue(app.buttons["saveLinkButton"].exists)
        XCTAssertTrue(app.buttons["inspirationCard.fixture-1"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.buttons["inspirationCard.fixture-1"].label,
                       "Three slow serves for a calmer toss, Coach Maya, Instagram")
        XCTAssertEqual(app.buttons["inspirationCard.fixture-2"].label,
                       "Before and after: one week of serve practice, @maker, TikTok, Used")
        // A video with no title, creator or cover still reads as a saved video.
        XCTAssertEqual(app.buttons["inspirationCard.fixture-3"].label, "YouTube video, YouTube")
        attachScreenshot(named: "inspiration-grid")

        app.buttons["inspirationFilter.tiktok"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-2"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["inspirationCard.fixture-1"].exists)
        app.buttons["inspirationFilter.all"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-1"].waitForExistence(timeout: 5))

        app.buttons["inspirationFilter.unused"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-1"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["inspirationCard.fixture-2"].exists)
        app.buttons["inspirationFilter.tiktok"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-4"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["inspirationCard.fixture-2"].exists)
        attachScreenshot(named: "inspiration-filtered")

        app.buttons["filterInspirationChannels"].tap()
        app.buttons["Kodoku Tennis (Instagram)"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["inspirationEmpty"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["No matches"].exists)
        attachScreenshot(named: "inspiration-no-matches")

        app.tabBars.buttons["Posts"].tap()
        XCTAssertTrue(app.buttons["newPostButton"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["inspirationCard.fixture-1"].exists)
    }

    func testInspirationDetailKeepsNoteChannelsAndUndoesRemoval() {
        let app = openInspiration("inspirationLoaded")
        app.buttons["inspirationCard.fixture-1"].tap()
        let note = app.textViews["inspirationNote"]
        XCTAssertTrue(note.waitForExistence(timeout: 5))
        XCTAssertEqual(note.value as? String, "Borrow the slow-motion opener")
        note.tap()
        note.typeText("Open on the serve. ")
        attachScreenshot(named: "inspiration-detail")

        let used = app.buttons["inspirationToggleUsed"]
        XCTAssertEqual(used.label, "Mark as used")
        used.tap()
        XCTAssertTrue(app.buttons["Mark as not used"].waitForExistence(timeout: 5))
        let tiktok = app.switches["channelTile.fixture-tiktok"]
        XCTAssertEqual(tiktok.value as? String, "0")
        tiktok.tap()
        XCTAssertEqual(app.switches["channelTile.fixture-tiktok"].value as? String, "1")

        app.buttons["inspirationDone"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-1"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.buttons["inspirationCard.fixture-1"].label,
                       "Three slow serves for a calmer toss, Coach Maya, Instagram, Used")
        app.buttons["inspirationCard.fixture-1"].tap()
        XCTAssertEqual(app.textViews["inspirationNote"].value as? String, "Open on the serve. Borrow the slow-motion opener")

        app.buttons["inspirationRemove"].tap()
        XCTAssertTrue(app.buttons["inspirationUndoRemove"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["inspirationCard.fixture-1"].exists)
        attachScreenshot(named: "inspiration-removed")
        app.buttons["inspirationUndoRemove"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-1"].waitForExistence(timeout: 5))
    }

    func testSaveALinkExplainsWhatWorksAndKeepsTheText() {
        let app = openInspiration("inspirationLoaded")
        app.buttons["saveLinkButton"].tap()
        let field = app.textFields["saveLinkField"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["saveLinkSubmit"].isEnabled)
        field.typeText("https://example.com/video")
        app.buttons["saveLinkSubmit"].tap()
        XCTAssertEqual(app.staticTexts["saveLinkMessage"].label, "Post0 can save Instagram, TikTok and YouTube links.")
        XCTAssertEqual(field.value as? String, "https://example.com/video")
        attachScreenshot(named: "save-link-unsupported")

        field.press(forDuration: 1.2)
        app.menuItems["Select All"].tap()
        field.typeText("Check this out https://www.tiktok.com/@maker/video/7399 so good")
        app.buttons["saveLinkSubmit"].tap()
        XCTAssertTrue(app.buttons["inspirationCard.fixture-101"].waitForExistence(timeout: 8))
        XCTAssertFalse(field.exists)
    }

    func testInspirationEmptyLoadingAndFailureStates() {
        for (scenario, elementID, screenshot) in [
            ("inspirationEmpty", "inspirationEmpty", "inspiration-empty"),
            ("inspirationLoading", "inspirationLoading", "inspiration-loading"),
            ("inspirationFailure", "inspirationFailure", "inspiration-failure")
        ] {
            let app = openInspiration(scenario)
            XCTAssertTrue(app.descendants(matching: .any)[elementID].waitForExistence(timeout: 5))
            attachScreenshot(named: screenshot)
            if scenario == "inspirationEmpty" {
                XCTAssertTrue(app.staticTexts["Nothing saved yet"].exists)
            }
            app.terminate()
        }
    }

    private func openInspiration(_ scenario: String) -> XCUIApplication {
        let app = launchScenario(scenario)
        let tab = app.tabBars.buttons["Ideas"]
        XCTAssertTrue(tab.waitForExistence(timeout: 8))
        tab.tap()
        return app
    }

    private func launchScenario(_ scenario: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureScenario", scenario]
        app.launch()
        return app
    }

    private func scrollTo(_ element: XCUIElement, in app: XCUIApplication) {
        for _ in 0..<8 {
            if element.isHittable { return }
            app.swipeUp()
        }
    }

    func testProBillingOpensDedicatedPage() {
        let app = XCUIApplication()
        app.launchArguments = ["-post0FixtureAuthenticated", "-post0FixtureSettings", "-post0FixturePro"]
        app.launch()
        let billing = app.buttons["settingsBillingButton"]
        XCTAssertTrue(billing.waitForExistence(timeout: 8))
        XCTAssertFalse(app.buttons["settingsManageProButton"].exists)
        attachScreenshot(named: "Settings")
        billing.tap()
        XCTAssertTrue(app.buttons["settingsManageProButton"].waitForExistence(timeout: 5))
        let cycle = app.descendants(matching: .any)["billingCycle"]
        XCTAssertTrue(cycle.waitForExistence(timeout: 3))
        XCTAssertTrue(cycle.label.contains("Monthly") || (cycle.value as? String) == "Monthly")
        attachScreenshot(named: "Billing")
    }

    private func attachScreenshot(named name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
