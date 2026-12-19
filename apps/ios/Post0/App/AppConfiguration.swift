import Foundation

enum AppConfigurationError: Error {
    case missingURL(String)
}

struct AppConfiguration {
    let session: SessionConfiguration

    static let supportURL = URL(string: "mailto:hello@post0.ai")!

    static func bundled(_ bundle: Bundle = .main, defaults: UserDefaults = .standard) throws -> AppConfiguration {
        #if DEBUG
        // `-post0DebugAPIOrigin http://127.0.0.1:4310` (or the same key written to the app's defaults) points a debug build at a local server.
        if let origin = defaults.string(forKey: "post0DebugAPIOrigin").flatMap(URL.init(string:)) {
            return AppConfiguration(session: try SessionConfiguration(
                frontendBaseURL: origin, apiBaseURL: origin.appendingPathComponent("api"), environment: .localhostDevelopment
            ))
        }
        let dev = URL(string: "https://dev.post0.ai")!
        return AppConfiguration(session: try SessionConfiguration(
            frontendBaseURL: dev, apiBaseURL: dev.appendingPathComponent("api")
        ))
        #else
        func url(for key: String) throws -> URL {
            guard let value = bundle.object(forInfoDictionaryKey: key) as? String,
                  let url = URL(string: value) else {
                throw AppConfigurationError.missingURL(key)
            }
            return url
        }
        return AppConfiguration(session: try SessionConfiguration(
            frontendBaseURL: url(for: "Post0FrontendURL"),
            apiBaseURL: url(for: "Post0APIURL")
        ))
        #endif
    }
}
