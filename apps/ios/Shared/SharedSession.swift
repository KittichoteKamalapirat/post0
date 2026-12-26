import Foundation
import Security

/// What the share extension needs to act as the signed-in person: where the server is and the cookies the app owns.
struct SharedSessionRecord: Codable, Equatable, Sendable {
    struct Cookie: Codable, Equatable, Sendable {
        let name: String
        let value: String
        let domain: String
        let path: String
        let expires: Date?
        let isSecure: Bool
        let isHTTPOnly: Bool
    }

    let frontendBaseURL: URL
    let apiBaseURL: URL
    /// The member and workspace the app is showing, as `member|workspace`. Nil until the app has identified them.
    var scope: String?
    let cookies: [Cookie]

    init(configuration: SessionConfiguration, cookies: [HTTPCookie], scope: String?) {
        frontendBaseURL = configuration.frontendBaseURL
        apiBaseURL = configuration.apiBaseURL
        self.scope = scope
        self.cookies = cookies.map {
            Cookie(name: $0.name, value: $0.value, domain: $0.domain, path: $0.path, expires: $0.expiresDate,
                   isSecure: $0.isSecure, isHTTPOnly: $0.isHTTPOnly)
        }
    }

    var httpCookies: [HTTPCookie] {
        cookies.compactMap { cookie in
            var properties: [HTTPCookiePropertyKey: Any] = [
                .name: cookie.name, .value: cookie.value, .domain: cookie.domain, .path: cookie.path
            ]
            if let expires = cookie.expires { properties[.expires] = expires }
            if cookie.isSecure { properties[.secure] = "TRUE" }
            if cookie.isHTTPOnly { properties[HTTPCookiePropertyKey("HttpOnly")] = "TRUE" }
            return HTTPCookie(properties: properties)
        }
    }
}

protocol SharedSessionStoring: Sendable {
    func save(_ record: SharedSessionRecord) async throws
    func load() async throws -> SharedSessionRecord?
    func delete() async
}

enum SharedSessionError: Error, Equatable {
    case keychain(OSStatus)
}

/// The session in the Keychain access group both the app and the share extension belong to. The cookies
/// open the person's account, so they live only here: never in defaults, files or logs.
actor KeychainSharedSessionStore: SharedSessionStoring {
    private let accessGroup: String
    private let service: String

    init(accessGroup: String, service: String = "ai.post0.shared-session") {
        self.accessGroup = accessGroup
        self.service = service
    }

    static func bundled(_ bundle: Bundle = .main) -> KeychainSharedSessionStore? {
        (bundle.object(forInfoDictionaryKey: "Post0KeychainAccessGroup") as? String).map {
            KeychainSharedSessionStore(accessGroup: $0)
        }
    }

    func save(_ record: SharedSessionRecord) throws {
        let data = try JSONEncoder().encode(record)
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(identity as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(identity.merging(attributes) { $1 } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw SharedSessionError.keychain(status) }
    }

    func load() throws -> SharedSessionRecord? {
        var result: CFTypeRef?
        let query = identity.merging([kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]) { $1 }
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else { throw SharedSessionError.keychain(status) }
        return try JSONDecoder().decode(SharedSessionRecord.self, from: data)
    }

    func delete() {
        SecItemDelete(identity as CFDictionary)
    }

    private var identity: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: "session",
         kSecAttrAccessGroup as String: accessGroup]
    }
}

/// Sends requests as the person the app is signed in as. It only reads the shared session: it never applies
/// a Set-Cookie, rotates a cookie or clears the session, because the app alone owns those. A refusal from the
/// server is reported as signed out and left for the app to resolve.
@MainActor
final class SharedSessionTransport: InspirationTransport {
    let configuration: SessionConfiguration
    private let cookies: [HTTPCookie]
    private let executor: any SessionHTTPExecutor
    private let now: () -> Date

    init(record: SharedSessionRecord, executor: (any SessionHTTPExecutor)? = nil,
         now: @escaping () -> Date = Date.init) throws {
        #if DEBUG
        let environment = SessionConfiguration.Environment.localhostDevelopment
        #else
        let environment = SessionConfiguration.Environment.production
        #endif
        configuration = try SessionConfiguration(frontendBaseURL: record.frontendBaseURL, apiBaseURL: record.apiBaseURL,
                                                 environment: environment)
        cookies = record.httpCookies
        self.executor = executor ?? URLSessionHTTPExecutor()
        self.now = now
    }

    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        guard let url = request.url, configuration.trustsAPI(url) else { throw SessionError.untrustedURL }
        let applicable = cookies
            .filter { configuration.owns($0) && CookiePolicy.applies($0, to: url, now: now()) }
            .sorted { $0.path.count > $1.path.count }
        let result = try await executor.execute(CookiePolicy.authenticating(request, with: applicable))
        guard result.1.url == url else { throw SessionError.untrustedURL }
        let status = result.1.statusCode
        // A plain 403 is a refusal of this request, not an ended session.
        if status == 401 || result.1.value(forHTTPHeaderField: "logout")?.lowercased() == "true" {
            throw SessionError.authenticationRequired
        }
        return result
    }
}
