import Foundation
import Observation
import WebKit

struct BillingIdentity: Equatable {
    let memberID: String
    let workspaceID: String
    var customerID: String { "workspace:" + workspaceID }
}

enum SessionState: Equatable {
    case restoring
    case signedOut
    case guest
    case authenticated
    case expired

    func billingIdentity(for scope: String) -> BillingIdentity? {
        guard self == .authenticated else { return nil }
        let parts = scope.split(separator: "|", omittingEmptySubsequences: false)
        guard parts.count == 2, !parts[0].isEmpty, !parts[1].isEmpty else { return nil }
        return BillingIdentity(memberID: String(parts[0]), workspaceID: String(parts[1]))
    }
}

@MainActor
protocol SessionCookieStore: AnyObject {
    func allCookies() async -> [HTTPCookie]
    func set(_ cookie: HTTPCookie) async
    func delete(_ cookie: HTTPCookie) async
}

@MainActor
final class WebKitSessionCookieStore: SessionCookieStore {
    private let store: WKHTTPCookieStore

    init(dataStore: WKWebsiteDataStore) { store = dataStore.httpCookieStore }

    func allCookies() async -> [HTTPCookie] {
        await withCheckedContinuation { continuation in
            store.getAllCookies { continuation.resume(returning: $0) }
        }
    }

    func set(_ cookie: HTTPCookie) async {
        await withCheckedContinuation { continuation in
            store.setCookie(cookie) { continuation.resume() }
        }
    }

    func delete(_ cookie: HTTPCookie) async {
        await withCheckedContinuation { continuation in
            store.delete(cookie) { continuation.resume() }
        }
    }
}

@MainActor
final class PersistentSessionCookieStore: SessionCookieStore {
    private let webKit: WebKitSessionCookieStore
    private let persistent: HTTPCookieStorage
    private let owns: (HTTPCookie) -> Bool

    init(dataStore: WKWebsiteDataStore,
         persistent: HTTPCookieStorage = .shared,
         owns: @escaping (HTTPCookie) -> Bool) {
        webKit = WebKitSessionCookieStore(dataStore: dataStore)
        self.persistent = persistent
        self.owns = owns
    }

    func allCookies() async -> [HTTPCookie] {
        let persisted = (persistent.cookies ?? []).filter(owns)
        for cookie in persisted {
            await webKit.set(cookie)
        }

        var cookiesByKey: [String: HTTPCookie] = [:]
        for cookie in persisted + (await webKit.allCookies()).filter(owns) {
            cookiesByKey[Self.key(for: cookie)] = cookie
        }
        return Array(cookiesByKey.values)
    }

    func set(_ cookie: HTTPCookie) async {
        guard owns(cookie) else { return }
        persistent.setCookie(cookie)
        await webKit.set(cookie)
    }

    func delete(_ cookie: HTTPCookie) async {
        persistent.deleteCookie(cookie)
        await webKit.delete(cookie)
    }

    private static func key(for cookie: HTTPCookie) -> String {
        [cookie.name, cookie.domain.lowercased(), cookie.path].joined(separator: "\u{0}")
    }
}

@MainActor
protocol SessionHTTPExecutor {
    func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse)
}

extension SessionHTTPExecutor {
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse) {
        throw SessionError.invalidConfiguration
    }
}

private class NoRedirectDelegate: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

private final class UploadProgressDelegate: NoRedirectDelegate, @unchecked Sendable {
    let progress: @MainActor @Sendable (Double) -> Void

    init(progress: @escaping @MainActor @Sendable (Double) -> Void) { self.progress = progress }

    func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64,
                    totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
        guard totalBytesExpectedToSend > 0 else { return }
        let fraction = min(1, max(0, Double(totalBytesSent) / Double(totalBytesExpectedToSend)))
        Task { @MainActor in progress(fraction) }
    }
}

@MainActor
final class URLSessionHTTPExecutor: SessionHTTPExecutor {
    private let session: URLSession

    init() {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.urlCredentialStorage = nil
        configuration.urlCache = nil
        session = URLSession(configuration: configuration, delegate: NoRedirectDelegate(), delegateQueue: nil)
    }

    func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw SessionError.invalidResponse }
        return (data, response)
    }

    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await session.upload(for: request, fromFile: file,
                                                       delegate: UploadProgressDelegate(progress: progress))
        guard let response = response as? HTTPURLResponse else { throw SessionError.invalidResponse }
        return (data, response)
    }
}

@MainActor
@Observable
final class Post0Session {
    let configuration: SessionConfiguration
    private(set) var state: SessionState = .signedOut
    @ObservationIgnored private let dataStore: WKWebsiteDataStore
    @ObservationIgnored private let cookies: any SessionCookieStore
    @ObservationIgnored private let executor: any SessionHTTPExecutor
    @ObservationIgnored private let now: () -> Date
    @ObservationIgnored private var generation: UInt64 = 0
    @ObservationIgnored private var mutationTail: Task<Void, Never>?

    init(configuration: SessionConfiguration,
         executor: (any SessionHTTPExecutor)? = nil,
         cookieStore: (any SessionCookieStore)? = nil,
         dataStore: WKWebsiteDataStore? = nil,
         now: @escaping () -> Date = Date.init) {
        self.configuration = configuration
        let owner = dataStore ?? .default()
        self.dataStore = owner
        cookies = cookieStore ?? PersistentSessionCookieStore(
            dataStore: owner,
            owns: configuration.owns
        )
        self.executor = executor ?? URLSessionHTTPExecutor()
        self.now = now
    }

    func makeWebViewConfiguration() -> WKWebViewConfiguration {
        let result = WKWebViewConfiguration()
        result.websiteDataStore = dataStore
        return result
    }

    func hasSavedSession() async -> Bool {
        let url = configuration.apiURL(path: "integrations/list")
        return await cookies.allCookies().contains {
            $0.name == "auth" && CookiePolicy.applies($0, to: url, now: now())
        }
    }

    func restore() async throws {
        let expectedGeneration = generation
        let previous = state
        state = .restoring
        do {
            let (data, response) = try await send(URLRequest(url: configuration.apiURL(path: "integrations/list")))
            guard generation == expectedGeneration else { throw SessionError.staleSession }
            guard response.statusCode == 200 else { throw SessionError.serverUnavailable }
            guard let payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  payload["integrations"] is [Any] else {
                throw SessionError.invalidResponse
            }
            state = response.value(forHTTPHeaderField: "post0-guest") == "true" ? .guest : .authenticated
        } catch {
            if generation == expectedGeneration {
                if case SessionError.authenticationRequired = error, previous == .signedOut {
                    state = .signedOut
                } else if state == .restoring {
                    state = previous == .restoring ? .signedOut : previous
                }
            }
            throw error
        }
    }

    func beginGuest() async throws {
        guard state == .signedOut || state == .expired else { return }
        var request = URLRequest(url: configuration.apiURL(path: "auth/guest"))
        request.httpMethod = "POST"
        let (_, response) = try await send(request)
        guard response.statusCode == 200 || response.statusCode == 201 else {
            throw SessionError.serverUnavailable
        }
        state = .guest
    }

    @discardableResult
    func receiveCallback(_ url: URL) async throws -> Bool {
        guard configuration.acceptsCallback(url) else { return false }
        try await restore()
        return true
    }

    func signOut() async {
        generation &+= 1
        state = .signedOut
        let task = enqueueMutation { [self] in
            for cookie in await cookies.allCookies() where configuration.owns(cookie) {
                await cookies.delete(cookie)
            }
        }
        await task.value
    }

    func expireWorkspaceSession() {
        generation &+= 1
        state = .expired
    }

    struct DeletionInfo: Decodable {
        let hasSubscription: Bool
        let hasAdditionalMembers: Bool
        var requiresAppleReauthentication: Bool?
        var requiresAppleManualRevocation: Bool?
    }

    func deletionInfo() async throws -> DeletionInfo {
        guard state == .authenticated || state == .guest else { throw SessionError.authenticationRequired }
        let request = URLRequest(url: configuration.apiURL(path: "user/delete-account-info"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        let (data, response) = try await send(request)
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        return try JSONDecoder().decode(DeletionInfo.self, from: data)
    }

    enum DeletionError: Error { case appleRevocationFailed }

    enum AppleRevocation {
        case authorizationCode(String)
        case manual
    }

    func deleteAccount(expectedScope: String, apple: AppleRevocation? = nil) async throws {
        let initial = state
        guard initial == .authenticated || initial == .guest else { throw SessionError.authenticationRequired }
        // Claiming a guest can leave both IDs unchanged. Verify the account type too.
        let identity = URLRequest(url: configuration.apiURL(path: "user/self"),
                                  cachePolicy: .reloadIgnoringLocalCacheData)
        let (data, result) = try await send(identity)
        guard state == initial, result.statusCode == 200,
              let person = try? JSONDecoder().decode(SettingsProfile.Identity.self, from: data),
              let org = person.orgId, "\(person.id)|\(org)" == expectedScope,
              (person.post0Guest ?? false) == (initial == .guest) else {
            throw SessionError.staleSession
        }
        var request = URLRequest(url: configuration.apiURL(path: "user/delete-account"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        switch apple {
        case .authorizationCode(let code):
            guard !code.isEmpty else { throw SessionError.invalidResponse }
            request.httpBody = try JSONEncoder().encode(["appleAuthorizationCode": code])
        case .manual:
            request.httpBody = try JSONEncoder().encode(["appleManualRevocation": true])
        case nil:
            request.httpBody = Data("{}".utf8)
        }
        let (_, response) = try await exchange(request, expectsLogout: true) { [executor] in
            try await executor.execute($0)
        }
        if response.statusCode == 422 { throw DeletionError.appleRevocationFailed }
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        await signOut()
    }

    func removeChannel(_ account: AccountID, expectedScope: String) async throws {
        guard state == .authenticated || state == .guest,
              PublishingWire.validIdentifier(account.rawValue),
              try await PublishingClient(session: self).identityScope() == expectedScope else {
            throw SessionError.staleSession
        }
        var request = URLRequest(url: configuration.apiURL(path: "integrations"))
        request.httpMethod = "DELETE"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["id": account.rawValue])
        let (_, response) = try await send(request)
        guard (200...204).contains(response.statusCode) else { throw SessionError.invalidResponse }
    }

    func setPaused(_ paused: Bool, account: AccountID) async throws {
        guard state == .authenticated else { throw SessionError.authenticationRequired }
        let path = paused ? "integrations/disable" : "integrations/enable"
        var request = URLRequest(url: configuration.apiURL(path: path))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["id": account.rawValue])
        let (_, response) = try await send(request)
        guard (200...201).contains(response.statusCode) else { throw SessionError.invalidResponse }
    }

    struct DeletionImpact: Codable, Equatable {
        let channels: Int
        let scheduledPosts: Int

        var summary: String {
            var changes: [String] = []
            if channels > 0 { changes.append("disconnect \(channels) \(channels == 1 ? "channel" : "channels")") }
            if scheduledPosts > 0 { changes.append("cancel \(scheduledPosts) scheduled \(scheduledPosts == 1 ? "post" : "posts")") }
            return changes.isEmpty ? "" : "Post0 will " + changes.joined(separator: " and ") + ". "
        }
    }

    struct WorkspaceActions: Decodable {
        let impact: DeletionImpact?
        let orgId: String
        let deleteBlocked: String?
        let mergeSources: [SettingsProfile.Identity]
    }

    struct WorkspaceFailure: LocalizedError, Decodable {
        let message: String
        var errorDescription: String? { message }
    }

    enum WorkspaceChange {
        case delete(DeletionImpact?)
        case merge(SettingsProfile.Identity)
    }

    func mergedDraftScopes(scope: String) async throws -> [String] {
        guard let identity = state.billingIdentity(for: scope) else { throw SessionError.staleSession }
        let request = URLRequest(url: configuration.apiURL(path: "user/workspace-merges"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        let (data, response) = try await exchange(request, expiresOnForbidden: false) { [executor] in
            try await executor.execute($0)
        }
        if response.statusCode == 404 { return [] }
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        struct Merges: Decodable { let orgId: String; let sourceIds: [String] }
        let merges = try JSONDecoder().decode(Merges.self, from: data)
        guard merges.orgId == identity.workspaceID, state == .authenticated else {
            throw SessionError.staleSession
        }
        return try merges.sourceIds.map { id in
            guard PublishingWire.validIdentifier(id), !id.contains("|"), id != merges.orgId else {
                throw SessionError.invalidResponse
            }
            return "\(identity.memberID)|\(id)"
        }
    }

    func workspaceActions(scope: String) async throws -> WorkspaceActions {
        guard let identity = state.billingIdentity(for: scope) else { throw SessionError.staleSession }
        let request = URLRequest(url: configuration.apiURL(path: "user/workspace-actions"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        let (data, response) = try await exchange(request, expiresOnForbidden: false) { [executor] in
            try await executor.execute($0)
        }
        if response.statusCode == 403 {
            return WorkspaceActions(impact: nil, orgId: identity.workspaceID,
                                    deleteBlocked: "Only the owner can manage this workspace.", mergeSources: [])
        }
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        let actions = try JSONDecoder().decode(WorkspaceActions.self, from: data)
        guard actions.orgId == identity.workspaceID else { throw SessionError.staleSession }
        return actions
    }

    func changeWorkspace(_ change: WorkspaceChange, scope: String) async throws -> String {
        guard let identity = state.billingIdentity(for: scope) else { throw SessionError.staleSession }
        let profile = try await SettingsProfile.load(session: self, ownerScope: scope)
        guard state == .authenticated, profile.activeID == identity.workspaceID else {
            throw SessionError.staleSession
        }
        struct ChangeBody: Encodable {
            let orgId: String
            var sourceId: String?
            var impact: DeletionImpact?
        }
        var body = ChangeBody(orgId: identity.workspaceID)
        let path: String
        switch change {
        case .delete(let impact):
            body.impact = impact
            path = "user/delete-workspace"
        case .merge(let source):
            guard source.id != identity.workspaceID, profile.choices.contains(where: { $0.id == source.id })
            else { throw SessionError.staleSession }
            path = "user/merge-workspace"
            body.sourceId = source.id
        }
        var request = URLRequest(url: configuration.apiURL(path: path))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await exchange(request, expiresOnForbidden: false) { [executor] in
            try await executor.execute($0)
        }
        guard (200...201).contains(response.statusCode) else {
            if let failure = try? JSONDecoder().decode(WorkspaceFailure.self, from: data) { throw failure }
            throw SessionError.invalidResponse
        }
        struct Result: Decodable { let orgId: String }
        let active = try JSONDecoder().decode(Result.self, from: data).orgId
        guard profile.choices.contains(where: { $0.id == active }),
              (active == identity.workspaceID) == (body.sourceId != nil) else { throw SessionError.staleSession }
        return active
    }

    func selectWorkspace(_ id: String) async throws {
        guard state == .authenticated, PublishingWire.validIdentifier(id) else {
            throw SessionError.staleSession
        }
        var request = URLRequest(url: configuration.apiURL(path: "user/change-org"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["id": id])
        let (_, response) = try await send(request)
        guard response.statusCode == 200 else { throw SessionError.serverUnavailable }
    }

    func startConnection(for provider: Provider) async throws -> URL {
        let url = try configuration.providerAuthorizationURL(for: provider)
        let (data, response) = try await send(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        if response.statusCode == 402 { throw SessionError.channelAccessDenied }
        guard response.statusCode == 200,
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let address = object["url"] as? String,
              let authorizationURL = URL(string: address),
              authorizationURL.scheme == "https", authorizationURL.host != nil else {
            throw SessionError.invalidResponse
        }
        return authorizationURL
    }

    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        try await exchange(request) { [executor] in try await executor.execute($0) }
    }

    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse) {
        guard file.isFileURL else { throw SessionError.invalidConfiguration }
        return try await exchange(request) { [executor] in
            try await executor.upload($0, fromFile: file, progress: progress)
        }
    }

    private func exchange(_ request: URLRequest, expectsLogout: Bool = false, expiresOnForbidden: Bool = true,
                          execute: (URLRequest) async throws -> (Data, HTTPURLResponse)) async throws -> (Data, HTTPURLResponse) {
        guard let url = request.url, configuration.trustsAPI(url) else { throw SessionError.untrustedURL }
        let expectedGeneration = generation
        await mutationTail?.value
        let applicable = await cookies.allCookies()
            .filter { CookiePolicy.applies($0, to: url, now: now()) }
            .sorted { $0.path.count > $1.path.count }
        guard generation == expectedGeneration else { throw SessionError.staleSession }
        var authenticatedRequest = request
        authenticatedRequest.httpShouldHandleCookies = false
        // Caller-supplied authentication cannot bypass the single cookie owner.
        for header in ["Cookie", "auth", "showorg", "impersonate", "Authorization"] {
            authenticatedRequest.setValue(nil, forHTTPHeaderField: header)
        }
        for (name, value) in HTTPCookie.requestHeaderFields(with: applicable) {
            authenticatedRequest.setValue(value, forHTTPHeaderField: name)
        }
        let result = try await execute(authenticatedRequest)
        guard generation == expectedGeneration else { throw SessionError.staleSession }
        guard result.1.url == url else { throw SessionError.untrustedURL }
        let response = result.1
        var fields: [String: String] = [:]
        for (key, value) in response.allHeaderFields {
            if let key = key as? String { fields[key] = String(describing: value) }
        }
        let responseCookies = HTTPCookie.cookies(withResponseHeaderFields: fields, for: url)
        let task = enqueueMutation { [self] in
            for cookie in responseCookies {
                guard generation == expectedGeneration else { return }
                guard configuration.owns(cookie),
                      CookiePolicy.domainMatches(cookie.domain, host: url.host ?? "") else { continue }
                if cookie.expiresDate.map({ $0 <= now() }) == true {
                    await cookies.delete(cookie)
                } else {
                    await cookies.set(cookie)
                }
            }
        }
        await task.value
        guard generation == expectedGeneration else { throw SessionError.staleSession }
        if response.statusCode == 401 || (expiresOnForbidden && response.statusCode == 403) ||
            (!expectsLogout && response.value(forHTTPHeaderField: "logout")?.lowercased() == "true") {
            state = .expired
            throw SessionError.authenticationRequired
        }
        return result
    }

    private func enqueueMutation(_ operation: @escaping @MainActor () async -> Void) -> Task<Void, Never> {
        let predecessor = mutationTail
        let task = Task { @MainActor in
            await predecessor?.value
            await operation()
        }
        mutationTail = task
        return task
    }
}
