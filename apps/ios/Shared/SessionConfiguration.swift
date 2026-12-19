import Foundation

enum SessionError: Error, Equatable {
    case invalidConfiguration
    case untrustedURL
    case invalidResponse
    case authenticationRequired
    case staleSession
    case serverUnavailable
    case channelAccessDenied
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

    func providerAuthorizationURL(for provider: Provider) throws -> URL {
        let endpoint = apiURL(path: "integrations/social/\(provider.integrationIdentifier)")
        guard var components = URLComponents(url: endpoint, resolvingAgainstBaseURL: false) else {
            throw SessionError.invalidConfiguration
        }
        components.queryItems = [
            URLQueryItem(name: "redirectUrl", value: "post0://integrations"),
            URLQueryItem(name: "onboarding", value: "true")
        ]
        guard let url = components.url else { throw SessionError.invalidConfiguration }
        return url
    }

    var privacyPolicyURL: URL { frontendOriginURL(path: "privacy") }
    var termsOfServiceURL: URL { frontendOriginURL(path: "terms") }

    func trustsFrontend(_ url: URL) -> Bool { Self.sameOrigin(url, frontendBaseURL) }

    func trustsAPI(_ url: URL) -> Bool {
        guard Self.sameOrigin(url, apiBaseURL) else { return false }
        let basePath = apiBaseURL.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return basePath.isEmpty || url.path == "/" + basePath || url.path.hasPrefix("/" + basePath + "/")
    }

    func completesConnection(_ url: URL, for provider: Provider) -> Bool {
        guard acceptsCallback(url), url.host == "integrations",
              let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems else { return false }
        return query.filter { $0.name == "added" }.map(\.value) == [provider.integrationIdentifier]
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
            if host == "dev.post0.ai" && cookie.domain.lowercased() == ".post0.ai" { return false }
            return CookiePolicy.domainMatches(cookie.domain, host: host)
        }
    }

    private static func sameOrigin(_ url: URL, _ base: URL) -> Bool {
        guard url.user == nil, url.password == nil else { return false }
        func port(_ value: URL) -> Int { value.port ?? (value.scheme == "https" ? 443 : 80) }
        return url.scheme == base.scheme && url.host?.lowercased() == base.host?.lowercased() && port(url) == port(base)
    }

    private func frontendOriginURL(path: String) -> URL {
        var components = URLComponents()
        components.scheme = frontendBaseURL.scheme
        components.host = frontendBaseURL.host
        components.port = frontendBaseURL.port
        components.path = path.isEmpty ? "/" : "/" + path
        guard let url = components.url else {
            preconditionFailure("Validated frontend origin could not form a URL")
        }
        return url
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

    /// The request with only these cookies attached. Caller-supplied authentication cannot bypass the cookie owner.
    static func authenticating(_ request: URLRequest, with cookies: [HTTPCookie]) -> URLRequest {
        var request = request
        request.httpShouldHandleCookies = false
        for header in ["Cookie", "auth", "showorg", "impersonate", "Authorization"] {
            request.setValue(nil, forHTTPHeaderField: header)
        }
        for (name, value) in HTTPCookie.requestHeaderFields(with: cookies) {
            request.setValue(value, forHTTPHeaderField: name)
        }
        return request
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
