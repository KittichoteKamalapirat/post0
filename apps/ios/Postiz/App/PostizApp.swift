import SwiftUI

@main
struct PostizApp: App {
    @StateObject private var model: AppModel
    private let fixtureMode: Bool
    private let fixtureAuthenticated: Bool
    private let fixtureSettings: Bool
    private let fixtureScenario: FixtureScenario?

    init() {
        let arguments = ProcessInfo.processInfo.arguments
        let scenario = FixtureScenario(arguments: arguments)
        let isFixtureMode = arguments.contains("-postizFixtureMode") || scenario != nil
        let isFixtureAuthenticated = arguments.contains("-postizFixtureAuthenticated") || scenario?.isAuthenticated == true
        let appModel = isFixtureAuthenticated ? AppModel.fixture(scenario: scenario ?? .historyLoaded) : AppModel.live()
        fixtureMode = isFixtureMode
        fixtureAuthenticated = isFixtureAuthenticated
        fixtureSettings = arguments.contains("-postizFixtureSettings")
        fixtureScenario = scenario
        _model = StateObject(wrappedValue: appModel)
    }

    var body: some Scene {
        WindowGroup {
            PostizRootView(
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
