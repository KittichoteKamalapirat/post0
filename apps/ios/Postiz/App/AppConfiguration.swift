import Foundation

enum AppConfigurationError: Error {
    case missingURL(String)
}

struct AppConfiguration {
    let session: SessionConfiguration

    static let supportURL = URL(string: "mailto:hello@post0.ai")!

    static func bundled(_ bundle: Bundle = .main) throws -> AppConfiguration {
        func url(for key: String) throws -> URL {
            guard let value = bundle.object(forInfoDictionaryKey: key) as? String,
                  let url = URL(string: value) else {
                throw AppConfigurationError.missingURL(key)
            }
            return url
        }
        return AppConfiguration(session: try SessionConfiguration(
            frontendBaseURL: url(for: "PostizFrontendURL"),
            apiBaseURL: url(for: "PostizAPIURL")
        ))
    }
}
