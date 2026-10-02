import Foundation

enum PublishingError: LocalizedError, Equatable {
    case invalidResponse
    case invalidMedia
    case invalidProviderSettings
    case rejected
    case unknownAccount

    var errorDescription: String? {
        switch self {
        case .invalidProviderSettings:
            "TikTok's current account permissions do not allow these settings or this video duration."
        case .invalidMedia:
            "The uploaded video response was invalid."
        case .rejected:
            "Post0 rejected the request."
        case .unknownAccount, .invalidResponse:
            "Post0 returned an invalid response."
        }
    }
}

struct UploadedMedia: Equatable, Sendable {
    let videoID: VideoID
    let id: String
    let path: String
}

@MainActor
protocol PublishingTransport {
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse)
}

extension PostizSession: PublishingTransport {}

@MainActor
final class PublishingClient {
    private let configuration: SessionConfiguration
    private let transport: any PublishingTransport
    private let now: () -> Date
    private var providers: [AccountID: Provider] = [:]
    private var receipts: [VideoID: UploadedMedia] = [:]

    convenience init(session: PostizSession) {
        self.init(configuration: session.configuration, transport: session)
    }

    init(configuration: SessionConfiguration, transport: any PublishingTransport, now: @escaping () -> Date = Date.init) {
        self.configuration = configuration
        self.transport = transport
        self.now = now
    }

    func accounts() async throws -> [ConnectedAccount] {
        let (data, response) = try await transport.send(URLRequest(url: configuration.apiURL(path: "integrations/list")))
        guard response.statusCode == 200 else { throw PublishingError.rejected }
        let accounts = try PublishingWire.accounts(data)
        providers = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id, $0.provider) })
        return accounts
    }

    func identityScope() async throws -> String {
        let (data, response) = try await transport.send(URLRequest(url: configuration.apiURL(path: "user/self")))
        guard response.statusCode == 200,
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let userID = value["id"] as? String,
              let organizationID = value["orgId"] as? String,
              PublishingWire.validIdentifier(userID),
              PublishingWire.validIdentifier(organizationID) else {
            throw PublishingError.invalidResponse
        }
        return "\(userID)|\(organizationID)"
    }

    func upload(video: LocalVideo,
                progress: @escaping @MainActor @Sendable (Double) -> Void = { _ in }) async throws -> UploadedMedia {
        if let receipt = receipts[video.id] { progress(1); return receipt }
        let preparation = Task.detached { try MultipartVideo.create(video: video) }
        let body = try await withTaskCancellationHandler {
            try await preparation.value
        } onCancel: { preparation.cancel() }
        defer { body.remove() }
        try Task.checkCancellation()
        var request = URLRequest(url: configuration.apiURL(path: "media/upload-server"))
        request.httpMethod = "POST"
        request.setValue("multipart/form-data; boundary=\(body.boundary)", forHTTPHeaderField: "Content-Type")
        request.setValue(String(body.byteCount), forHTTPHeaderField: "Content-Length")
        let (data, response) = try await transport.upload(request, fromFile: body.fileURL, progress: progress)
        guard (200...299).contains(response.statusCode) else { throw PublishingError.rejected }
        let receipt = try PublishingWire.receipt(data, video: video.id, configuration: configuration)
        receipts[video.id] = receipt
        progress(1)
        return receipt
    }

    func validateProviderRequirements(for draft: DraftPost) async throws {
        for destination in draft.destinations {
            guard case .tiktok(let settings) = destination.configuration else { continue }
            var request = URLRequest(url: configuration.apiURL(path: "integrations/function"))
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: [
                "name": "creatorInfo",
                "id": destination.account.id.rawValue,
                "data": NSNull()
            ], options: [.sortedKeys])
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let (data, response) = try await transport.send(request)
            guard (200...299).contains(response.statusCode),
                  let info = try? JSONDecoder().decode(TikTokCreatorInfoDTO.self, from: data),
                  info.canPost,
                  info.privacyLevelOptions.contains(settings.privacy.rawValue),
                  !settings.allowComments || !info.commentDisabled,
                  !settings.allowDuet || !info.duetDisabled,
                  !settings.allowStitch || !info.stitchDisabled,
                  info.maximumVideoDurationSeconds > 0,
                  draft.video.durationSeconds <= Double(info.maximumVideoDurationSeconds) else {
                throw PublishingError.invalidProviderSettings
            }
        }
    }

    func publish(draft: DraftPost, media: UploadedMedia,
                 onEvent: (PublishEvent) -> Void = { _ in }) async -> [AccountID: DestinationState] {
        var outcomes: [AccountID: DestinationState] = [:]
        for destination in draft.destinations {
            let account = destination.account.id
            providers[account] = destination.account.provider
            if Task.isCancelled {
                outcomes[account] = .cancelled
                onEvent(.cancelled(account))
                continue
            }
            onEvent(.submissionStarted(account))
            let body: Data
            do {
                guard media.videoID == draft.video.id else { throw PublishingError.invalidMedia }
                body = try PublishingWire.post(text: draft.text, destination: destination, media: media, date: now())
            } catch {
                outcomes[account] = .failed(postID: nil, reason: "Review the video and platform settings.", recovery: .editDraft)
                onEvent(.failed(account, "Review the video and platform settings.", .editDraft))
                continue
            }
            var request = URLRequest(url: configuration.apiURL(path: "posts"))
            request.httpMethod = "POST"
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            do {
                let (data, response) = try await transport.send(request)
                if (200...299).contains(response.statusCode) {
                    let post = try PublishingWire.acceptance(data, account: account)
                    outcomes[account] = .accepted(post)
                    onEvent(.accepted(account, post))
                } else if [400, 401, 402, 403, 404, 405, 413, 415, 422, 429].contains(response.statusCode) {
                    let recovery: FailureRecovery = [401, 403].contains(response.statusCode) ? .signIn : .editDraft
                    outcomes[account] = .failed(postID: nil, reason: "Post0 did not accept this post.", recovery: recovery)
                    onEvent(.failed(account, "Post0 did not accept this post.", recovery))
                } else {
                    outcomes[account] = .outcomeUnknown(postID: nil)
                    onEvent(.outcomeUnknown(account, nil))
                }
            } catch SessionError.authenticationRequired {
                outcomes[account] = .failed(postID: nil, reason: "Sign in to Post0 again.", recovery: .signIn)
                onEvent(.failed(account, "Sign in to Post0 again.", .signIn))
            } catch {
                // After dispatch, a missing or malformed response cannot prove that no post was created.
                outcomes[account] = .outcomeUnknown(postID: nil)
                onEvent(.outcomeUnknown(account, nil))
            }
        }
        return outcomes
    }

    func statuses(for posts: [AccountID: PostID], around date: Date) async throws -> [AccountID: DestinationState] {
        guard !posts.isEmpty else { return [:] }
        guard posts.keys.allSatisfy({ providers[$0] != nil }) else { throw PublishingError.unknownAccount }
        var components = URLComponents(url: configuration.apiURL(path: "posts"), resolvingAgainstBaseURL: false)!
        let formatter = ISO8601DateFormatter()
        components.queryItems = [
            URLQueryItem(name: "startDate", value: formatter.string(from: date.addingTimeInterval(-86_400))),
            URLQueryItem(name: "endDate", value: formatter.string(from: date.addingTimeInterval(86_400)))
        ]
        let (data, response) = try await transport.send(URLRequest(url: components.url!))
        guard response.statusCode == 200 else { throw PublishingError.rejected }
        return try PublishingWire.statuses(data, expected: posts, providers: providers)
    }

    func clearSessionData() {
        providers.removeAll()
        receipts.removeAll()
    }
}

enum PublishingWire {
    static func validIdentifier(_ value: String) -> Bool {
        !value.isEmpty && value.count <= 256 && value.trimmingCharacters(in: .whitespacesAndNewlines) == value &&
            value.unicodeScalars.allSatisfy { !CharacterSet.controlCharacters.contains($0) }
    }

    static func provider(_ identifier: String) -> Provider? {
        identifier == "instagram-standalone" ? .instagram : Provider(rawValue: identifier)
    }

    static func accounts(_ data: Data) throws -> [ConnectedAccount] {
        let envelope = try JSONDecoder().decode(AccountsDTO.self, from: data)
        var seen = Set<String>()
        return try envelope.integrations.compactMap { value in
            guard validIdentifier(value.id), seen.insert(value.id).inserted else { throw PublishingError.invalidResponse }
            guard let provider = provider(value.identifier) else { return nil }
            guard !value.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw PublishingError.invalidResponse }
            let availability: AccountAvailability = value.disabled || value.inBetweenSteps
                ? .unavailable(reason: "Finish connecting this account in Post0.")
                : value.refreshNeeded ? .reconnectRequired : .ready
            return ConnectedAccount(id: try AccountID(value.id), provider: provider, displayName: value.name, availability: availability)
        }
    }

    static func receipt(_ data: Data, video: VideoID, configuration: SessionConfiguration) throws -> UploadedMedia {
        let value = try JSONDecoder().decode(ReceiptDTO.self, from: data)
        guard validIdentifier(value.id), let url = URL(string: value.path),
              url.user == nil, url.password == nil, url.fragment == nil,
              url.path.lowercased().hasSuffix(".mp4"),
              !url.path.split(separator: "/").contains(".."),
              (url.scheme == "https" && url.host?.isEmpty == false) ||
                (url.scheme == "http" && configuration.trustsFrontend(url)) ||
                (url.scheme == nil && value.path.hasPrefix("/") && !value.path.hasPrefix("//")) else {
            throw PublishingError.invalidMedia
        }
        return UploadedMedia(videoID: video, id: value.id, path: value.path)
    }

    static func post(text: PostText, destination: Destination, media: UploadedMedia, date: Date) throws -> Data {
        let settings: [String: Any]
        switch destination.configuration {
        case .instagram:
            settings = ["post_type": "post"]
        case .youtube(let value):
            settings = ["title": try text.youtubeTitle(), "type": value.visibility.rawValue,
                        "selfDeclaredMadeForKids": value.madeForKids ? "yes" : "no"]
        case .tiktok(let value):
            guard !value.brandedContent || value.privacy != .selfOnly,
                  value.discloseCommercialContent == (value.brandedContent || value.yourBrand) else {
                throw PublishingError.invalidResponse
            }
            settings = ["content_posting_method": "DIRECT_POST", "privacy_level": value.privacy.rawValue,
                        "duet": value.allowDuet, "stitch": value.allowStitch, "comment": value.allowComments,
                        "brand_content_toggle": value.brandedContent, "brand_organic_toggle": value.yourBrand,
                        "disclose": value.discloseCommercialContent, "video_made_with_ai": value.aiGenerated,
                        "autoAddMusic": "no"]
        }
        return try JSONSerialization.data(withJSONObject: [
            "type": "now", "shortLink": false, "date": ISO8601DateFormatter().string(from: date), "tags": [],
            "posts": [["integration": ["id": destination.account.id.rawValue],
                       "value": [["content": text.value, "image": [["id": media.id, "path": media.path]]]],
                       "settings": settings]]
        ], options: [.sortedKeys])
    }

    static func acceptance(_ data: Data, account: AccountID) throws -> PostID {
        let results = try JSONDecoder().decode([AcceptanceDTO].self, from: data)
        guard results.count == 1, let value = results.first, value.integration == account.rawValue,
              validIdentifier(value.postId) else { throw PublishingError.invalidResponse }
        return try PostID(value.postId)
    }

    static func statuses(_ data: Data, expected: [AccountID: PostID], providers: [AccountID: Provider]) throws -> [AccountID: DestinationState] {
        let payload = try JSONDecoder().decode(CalendarDTO.self, from: data)
        guard Set(expected.values).count == expected.count else { throw PublishingError.invalidResponse }
        let accountsByPost = Dictionary(uniqueKeysWithValues: expected.map { ($0.value.rawValue, $0.key) })
        var results: [AccountID: DestinationState] = [:]
        for row in payload.p {
            guard validIdentifier(row.i), validIdentifier(row.n.i) else { throw PublishingError.invalidResponse }
            guard let account = accountsByPost[row.i] else { continue }
            guard row.n.i == account.rawValue, provider(row.n.pi) == providers[account], results[account] == nil else {
                throw PublishingError.invalidResponse
            }
            let id = try PostID(row.i)
            switch row.s {
            case "QUEUE": results[account] = .processing(id)
            case "PUBLISHED": results[account] = .published(id)
            case "ERROR": results[account] = .failed(postID: id, reason: "The platform could not publish this post. Review it in Post0.", recovery: .inspectStatus)
            default: throw PublishingError.invalidResponse
            }
        }
        return results
    }
}

private struct AccountsDTO: Decodable { let integrations: [AccountDTO] }
private struct AccountDTO: Decodable {
    let id: String
    let identifier: String
    let name: String
    let disabled: Bool
    let inBetweenSteps: Bool
    let refreshNeeded: Bool
}
private struct ReceiptDTO: Decodable { let id: String; let path: String }
private struct AcceptanceDTO: Decodable { let postId: String; let integration: String }
private struct CalendarDTO: Decodable { let p: [CalendarPostDTO] }
private struct CalendarPostDTO: Decodable {
    let i: String
    let s: String
    let n: CalendarAccountDTO
}
private struct CalendarAccountDTO: Decodable { let i: String; let pi: String }
private struct TikTokCreatorInfoDTO: Decodable {
    let privacyLevelOptions: [String]
    let commentDisabled: Bool
    let duetDisabled: Bool
    let stitchDisabled: Bool
    let maximumVideoDurationSeconds: Int
    let canPost: Bool

    enum CodingKeys: String, CodingKey {
        case privacyLevelOptions = "privacy_level_options"
        case commentDisabled = "comment_disabled"
        case duetDisabled = "duet_disabled"
        case stitchDisabled = "stitch_disabled"
        case maximumVideoDurationSeconds = "max_video_post_duration_sec"
        case canPost = "can_post"
    }
}
