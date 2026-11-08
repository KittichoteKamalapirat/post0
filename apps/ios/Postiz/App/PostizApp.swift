import SwiftUI

@main
struct PostizApp: App {
    @AppStorage(AppAppearance.storageKey) private var appearance = AppAppearance.system
    @StateObject private var model: AppModel
    private let fixtureMode: Bool
    private let fixtureAuthenticated: Bool

    init() {
        let arguments = ProcessInfo.processInfo.arguments
        let isFixtureMode = arguments.contains("-postizFixtureMode")
        let isFixtureAuthenticated = arguments.contains("-postizFixtureAuthenticated")
        let appModel = isFixtureAuthenticated ? AppModel.fixture() : AppModel.live()
        fixtureMode = isFixtureMode
        fixtureAuthenticated = isFixtureAuthenticated
        _model = StateObject(wrappedValue: appModel)
    }

    var body: some Scene {
        WindowGroup {
            PostizRootView(
                model: model,
                fixtureMode: fixtureMode,
                fixtureAuthenticated: fixtureAuthenticated
            )
            .preferredColorScheme(appearance.colorScheme)
        }
    }
}
