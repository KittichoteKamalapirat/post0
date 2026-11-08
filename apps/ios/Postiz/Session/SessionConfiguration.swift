import Foundation

enum SessionError: Error, Equatable {
    case invalidConfiguration
    case untrustedURL
    case invalidResponse
    case authenticationRequired
    case staleSession
    case serverUnavailable
}

struct SessionConfiguration: Equatable {
    enum Environment { case production, localhostDevelopment }

    let frontendBaseURL: URL
    let apiBaseURL: URL
    let callbackScheme: String
    let callbackPathsByHost: [String: String]

    init(frontendBaseURL: URL, apiBaseURL: URL, environment: Environment = .production) throws {
        for url in [frontendBaseURL, apiBaseURL] {
            guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
                  let host = components.host, !host.isEmpty,
                  components.user == nil, components.password == nil,
                  components.query == nil, components.fragment == nil,
                  components.scheme == "https" ||
                    (environment == .localhostDevelopment && components.scheme == "http" &&
                     ["localhost", "127.0.0.1", "[::1]", "::1"].contains(host)) else {
                throw SessionError.invalidConfiguration
            }
        }
        self.frontendBaseURL = frontendBaseURL
        self.apiBaseURL = apiBaseURL
        callbackScheme = "post0"
        callbackPathsByHost = ["integrations": "", "auth": "/callback"]
    }

    func apiURL(path: String) -> URL {
        apiBaseURL.appendingPathComponent(path.trimmingCharacters(in: CharacterSet(charactersIn: "/")))
    }

    func trustsFrontend(_ url: URL) -> Bool { Self.sameOrigin(url, frontendBaseURL) }

    func trustsAPI(_ url: URL) -> Bool {
        guard Self.sameOrigin(url, apiBaseURL) else { return false }
        let basePath = apiBaseURL.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return basePath.isEmpty || url.path == "/" + basePath || url.path.hasPrefix("/" + basePath + "/")
    }

    func acceptsCallback(_ url: URL) -> Bool {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.scheme == callbackScheme,
              let host = components.host,
              let expectedPath = callbackPathsByHost[host],
              components.user == nil, components.password == nil, components.port == nil,
              components.percentEncodedPath == expectedPath,
              components.fragment == nil else { return false }
        return true
    }

    func owns(_ cookie: HTTPCookie) -> Bool {
        [frontendBaseURL, apiBaseURL].contains { url in
            guard let host = url.host else { return false }
            return CookiePolicy.domainMatches(cookie.domain, host: host)
        }
    }

    private static func sameOrigin(_ url: URL, _ base: URL) -> Bool {
        guard url.user == nil, url.password == nil else { return false }
        func port(_ value: URL) -> Int { value.port ?? (value.scheme == "https" ? 443 : 80) }
        return url.scheme == base.scheme && url.host?.lowercased() == base.host?.lowercased() && port(url) == port(base)
    }
}

enum CookiePolicy {
    static func domainMatches(_ domain: String, host: String) -> Bool {
        let domain = domain.lowercased()
        let host = host.lowercased()
        if domain.hasPrefix(".") {
            let suffix = String(domain.dropFirst())
            return host == suffix || host.hasSuffix("." + suffix)
        }
        return host == domain
    }

    static func applies(_ cookie: HTTPCookie, to url: URL, now: Date) -> Bool {
        guard let host = url.host, domainMatches(cookie.domain, host: host),
              !cookie.isSecure || url.scheme == "https",
              cookie.expiresDate.map({ $0 > now }) ?? true else { return false }
        let requestPath = url.path.isEmpty ? "/" : url.path
        let cookiePath = cookie.path.isEmpty ? "/" : cookie.path
        return requestPath == cookiePath ||
            (requestPath.hasPrefix(cookiePath) &&
             (cookiePath.hasSuffix("/") || requestPath.dropFirst(cookiePath.count).hasPrefix("/")))
    }
}
