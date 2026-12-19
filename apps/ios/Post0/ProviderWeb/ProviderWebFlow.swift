import Foundation

enum ProviderWebFlow: Equatable {
    case signIn
    case connectAccounts
    case providerSettings(provider: Provider, initialPayload: [String: ProviderWebJSON])

    var expectedCallbackHost: String? {
        switch self {
        case .signIn: "auth"
        case .connectAccounts: "integrations"
        case .providerSettings: nil
        }
    }
}

enum ProviderWebJSON: Equatable {
    case string(String)
    case number(Double)
    case bool(Bool)
    case object([String: ProviderWebJSON])
    case array([ProviderWebJSON])
    case null

    fileprivate var foundationValue: Any {
        switch self {
        case let .string(value): value
        case let .number(value): value
        case let .bool(value): value
        case let .object(value): value.mapValues(\.foundationValue)
        case let .array(value): value.map(\.foundationValue)
        case .null: NSNull()
        }
    }
}

enum ProviderWebCompletion: Equatable {
    case signedIn
    case accountsChanged
}

enum ProviderWebFailure: Error, Equatable {
    case invalidRoute
    case invalidSettingsPayload
    case malformedBridgeMessage
    case untrustedCallback
    case unsupportedNavigation
    case navigationFailed(String)
}

enum ProviderWebOutcome: Equatable {
    case completed(ProviderWebCompletion)
    case cancelled
    case failed(ProviderWebFailure)
}

struct ProviderWebPage: Equatable {
    let url: URL
    let initializationScript: String?
}

struct ProviderWebRouter {
    let configuration: SessionConfiguration

    func page(for flow: ProviderWebFlow) throws -> ProviderWebPage {
        let path: String
        let script: String?
        switch flow {
        case .signIn:
            path = "auth/login"
            script = nil
        case .connectAccounts:
            path = "provider/add"
            script = Self.nativeMessageBridge
        case let .providerSettings(provider, payload):
            path = "provider/\(provider.rawValue)"
            script = try Self.settingsScript(payload)
        }
        let url = configuration.frontendBaseURL.appendingPathComponent(path)
        guard configuration.trustsFrontend(url) else { throw ProviderWebFailure.invalidRoute }
        return ProviderWebPage(url: url, initializationScript: script)
    }

    func completion(for callback: URL, flow: ProviderWebFlow) throws -> ProviderWebCompletion? {
        guard callback.scheme?.lowercased() == configuration.callbackScheme else { return nil }
        guard configuration.acceptsCallback(callback) else { throw ProviderWebFailure.untrustedCallback }
        guard callback.host == flow.expectedCallbackHost else { throw ProviderWebFailure.untrustedCallback }
        switch flow {
        case .signIn: return .signedIn
        case .connectAccounts: return .accountsChanged
        case .providerSettings: return nil
        }
    }

    /// The web sign-in has no native callback: once the trusted frontend leaves its
    /// `/auth` pages, the user has signed in (the caller also checks for the auth cookie).
    func leftSignInPages(_ url: URL, flow: ProviderWebFlow) -> Bool {
        guard flow == .signIn, configuration.trustsFrontend(url) else { return false }
        let path = url.path
        return path != "/auth" && !path.hasPrefix("/auth/")
    }

    func trustsBridgeOrigin(scheme: String, host: String, port: Int, isMainFrame: Bool) -> Bool {
        guard isMainFrame else { return false }
        var components = URLComponents()
        components.scheme = scheme
        components.host = host
        if port > 0 { components.port = port }
        guard let url = components.url else { return false }
        return configuration.trustsFrontend(url)
    }

    private static func settingsScript(_ payload: [String: ProviderWebJSON]) throws -> String {
        let object = payload.mapValues(\.foundationValue)
        guard JSONSerialization.isValidJSONObject(object),
              let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]),
              let json = String(data: data, encoding: .utf8) else {
            throw ProviderWebFailure.invalidSettingsPayload
        }
        return "window.__PROVIDER_INIT__ = \(json);"
    }

    private static let nativeMessageBridge = """
    window.ReactNativeWebView = {
      postMessage: function(message) {
        window.webkit.messageHandlers.post0Native.postMessage(message);
      }
    };
    """
}

enum ProviderWebNavigationDecision: Equatable {
    case allow
    case complete(ProviderWebCompletion)
    case fail(ProviderWebFailure)
}

struct ProviderWebNavigationPolicy {
    let router: ProviderWebRouter
    let flow: ProviderWebFlow

    func decision(for url: URL) -> ProviderWebNavigationDecision {
        do {
            if let completion = try router.completion(for: url, flow: flow) {
                return .complete(completion)
            }
        } catch let error as ProviderWebFailure {
            return .fail(error)
        } catch {
            return .fail(.untrustedCallback)
        }

        guard let scheme = url.scheme?.lowercased() else { return .fail(.unsupportedNavigation) }
        if scheme == "about" && url.absoluteString == "about:blank" { return .allow }
        if scheme == "https" { return .allow }
        if scheme == "http", router.configuration.trustsFrontend(url) { return .allow }
        return .fail(.unsupportedNavigation)
    }
}

struct ProviderWebExternalRequest: Equatable {
    let url: URL

    init(messageBody: Any) throws {
        let data: Data
        if let string = messageBody as? String {
            data = Data(string.utf8)
        } else if JSONSerialization.isValidJSONObject(messageBody) {
            data = try JSONSerialization.data(withJSONObject: messageBody)
        } else {
            throw ProviderWebFailure.malformedBridgeMessage
        }
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              object.count == 2,
              object["type"] as? String == "open-external",
              let rawURL = object["url"] as? String,
              let url = URL(string: rawURL),
              url.scheme?.lowercased() == "https",
              url.user == nil,
              url.password == nil,
              url.host != nil else {
            throw ProviderWebFailure.malformedBridgeMessage
        }
        self.url = url
    }
}
