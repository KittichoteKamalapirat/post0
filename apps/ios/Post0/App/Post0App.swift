import SwiftUI

@main
struct Post0App: App {
    @StateObject private var model: AppModel
    private let fixtureMode: Bool
    private let fixtureAuthenticated: Bool
    private let fixtureSettings: Bool
    private let fixtureScenario: FixtureScenario?

    init() {
        let arguments = ProcessInfo.processInfo.arguments
        let scenario = FixtureScenario(arguments: arguments)
        let isFixtureMode = arguments.contains("-post0FixtureMode") || scenario != nil
        let isFixtureAuthenticated = arguments.contains("-post0FixtureAuthenticated") || scenario?.isAuthenticated == true
        let appModel = isFixtureAuthenticated ? AppModel.fixture(scenario: scenario ?? .historyLoaded) : AppModel.live()
        fixtureMode = isFixtureMode
        fixtureAuthenticated = isFixtureAuthenticated
        fixtureSettings = arguments.contains("-post0FixtureSettings")
        fixtureScenario = scenario
        _model = StateObject(wrappedValue: appModel)
        if !isFixtureMode && !isFixtureAuthenticated {
            // Decode the intro frames off the main thread, so its first frame doesn't wait on them.
            Task.detached(priority: .userInitiated) { _ = LaunchIntro.frames }
        }
    }

    var body: some Scene {
        WindowGroup {
            Post0RootView(
                model: model,
                fixtureMode: fixtureMode,
                fixtureAuthenticated: fixtureAuthenticated,
                fixtureSettings: fixtureSettings,
                fixtureScenario: fixtureScenario
            )
            .preferredColorScheme(.light)
        }
    }
}
