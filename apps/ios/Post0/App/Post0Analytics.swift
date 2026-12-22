import Foundation
import PostHog

// Product analytics in PostHog, the same project as post0.ai and the server.
// Events carry the Post0 user id once someone signs in or starts as a guest,
// so the app, the web app and server events (signups, publishes, billing)
// join on one person. Only that id is sent, never an email or a name.
// `$host` is the backend's host, so dev builds (dev.post0.ai) are filtered
// out the same way as the dev web app.
@MainActor
enum Post0Analytics {
    private static var configured = false

    static func configure(frontend: URL, bundle: Bundle = .main) {
        guard !configured,
              let key = bundle.object(forInfoDictionaryKey: "Post0PostHogKey") as? String,
              key.hasPrefix("phc_") else { return }
        let config = PostHogConfig(projectToken: key, host: "https://us.i.posthog.com")
        // SwiftUI screens are named by `screen(_:)`; swizzled view controllers would only say "UIHostingController".
        config.captureScreenViews = false
        config.personProfiles = .identifiedOnly
        PostHogSDK.shared.setup(config)
        PostHogSDK.shared.register(["$host": frontend.host ?? "", "client": "ios"])
        configured = true
    }

    /// `scope` is the session's "user|workspace" scope.
    static func identify(scope: String?) {
        guard configured, let user = scope?.split(separator: "|").first.map(String.init), !user.isEmpty,
              PostHogSDK.shared.getDistinctId() != user else { return }
        PostHogSDK.shared.identify(user)
    }

    static func reset() {
        guard configured else { return }
        PostHogSDK.shared.reset()
    }

    static func screen(_ name: String) {
        guard configured else { return }
        PostHogSDK.shared.screen(name)
    }
}
