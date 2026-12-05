import SwiftUI

@main
struct Post0App: App {
    @AppStorage(AppAppearance.storageKey) private var appearance = AppAppearance.system
    @StateObject private var model: AppModel
    private let fixtureMode: Bool
    private let fixtureAuthenticated: Bool

    init() {
        let arguments = ProcessInfo.processInfo.arguments
        let isFixtureMode = arguments.contains("-post0FixtureMode")
        let isFixtureAuthenticated = arguments.contains("-post0FixtureAuthenticated")
        let appModel = isFixtureAuthenticated ? AppModel.fixture() : AppModel.live()
        fixtureMode = isFixtureMode
        fixtureAuthenticated = isFixtureAuthenticated
        _model = StateObject(wrappedValue: appModel)

        // Tab titles sit large at the top left, in the rounded face used for headings.
        if let rounded = UIFont.systemFont(ofSize: 34, weight: .bold).fontDescriptor.withDesign(.rounded) {
            UINavigationBar.appearance().largeTitleTextAttributes = [.font: UIFont(descriptor: rounded, size: 34)]
        }
    }

    var body: some Scene {
        WindowGroup {
            Post0RootView(
                model: model,
                fixtureMode: fixtureMode,
                fixtureAuthenticated: fixtureAuthenticated
            )
            .preferredColorScheme(appearance.colorScheme)
        }
    }
}
