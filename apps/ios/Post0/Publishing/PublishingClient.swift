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

enum ProviderFailureCode: String {
    case tiktokPublicPostingUnavailable = "tiktok_public_posting_unavailable"
    case tiktokPrivacyMismatch = "tiktok_privacy_mismatch"

    func failure(for provider: Provider, postID: PostID) -> DestinationState {
        switch (self, provider) {
        case (.tiktokPublicPostingUnavailable, .tiktok):
            .failed(postID: postID, reason: "TikTok says this Post0 connection can only post privately. Contact Post0 support.", recovery: .contactSupport)
        case (.tiktokPrivacyMismatch, .tiktok):
            .failed(postID: postID, reason: "TikTok rejected the audience for this account. Refresh TikTok settings, choose an available audience, and try again.", recovery: .editDraft)
        default:
            .failed(postID: postID, reason: "The platform could not publish this post. Review it in Post0.", recovery: .inspectStatus)
        }
    }
}

struct UploadedMedia: Equatable, Sendable {
    let videoID: VideoID
    let id: String
    let path: String
}

struct TikTokCapabilities: Equatable, Sendable {
    let creatorNickname: String
    let creatorUsername: String?
    let privacyOptions: [TikTokPrivacy]
    let commentsAllowed: Bool
    let duetAllowed: Bool
    let stitchAllowed: Bool
    let maximumVideoDurationSeconds: Int
}

enum TikTokPublishingRequirement: Equatable {
    case unsupportedPrivacy
    case commentsForbidden
    case duetForbidden
    case stitchForbidden
    case videoTooLong
}

enum TikTokPublishingRequirements {
    static func violation(
        settings: TikTokConfiguration,
        capabilities: TikTokCapabilities,
        videoDurationSeconds: Double
    ) -> TikTokPublishingRequirement? {
        guard capabilities.privacyOptions.contains(settings.privacy) else { return .unsupportedPrivacy }
        guard !settings.allowComments || capabilities.commentsAllowed else { return .commentsForbidden }
        guard !settings.allowDuet || capabilities.duetAllowed else { return .duetForbidden }
        guard !settings.allowStitch || capabilities.stitchAllowed else { return .stitchForbidden }
        guard videoDurationSeconds <= Double(capabilities.maximumVideoDurationSeconds) else { return .videoTooLong }
        return nil
    }
}

@MainActor
protocol PublishingTransport {
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
    func upload(_ request: URLRequest, fromFile file: URL,
                progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> (Data, HTTPURLResponse)
}

extension Post0Session: PublishingTransport {}

@MainActor
final class PublishingClient {
    private let configuration: SessionConfiguration
    private let transport: any PublishingTransport
    private let now: () -> Date
    private var providers: [AccountID: Provider] = [:]
    private var receipts: [VideoID: UploadedMedia] = [:]

    convenience init(session: Post0Session) {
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
        let accounts = try PublishingWire.accounts(data, configuration: configuration)
        providers = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id, $0.provider) })
        return accounts
    }

    func signedInUser() async throws -> SignedInUser {
        let (data, response) = try await transport.send(URLRequest(url: configuration.apiURL(path: "user/self")))
        guard response.statusCode == 200,
              let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let userID = value["id"] as? String,
              let organizationID = value["orgId"] as? String,
              PublishingWire.validIdentifier(userID),
              PublishingWire.validIdentifier(organizationID) else {
            throw PublishingError.invalidResponse
        }
        return SignedInUser(
            scope: "\(userID)|\(organizationID)",
            name: PublishingWire.safePlainText(value["name"] as? String, limit: 120),
            email: PublishingWire.safePlainText(value["email"] as? String, limit: 254)
        )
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
            let capabilities: TikTokCapabilities
            do {
                capabilities = try await tiktokCapabilities(for: destination.account.id)
            } catch {
                throw PublishingError.invalidProviderSettings
            }
            guard TikTokPublishingRequirements.violation(
                settings: settings,
                capabilities: capabilities,
                videoDurationSeconds: draft.video.durationSeconds
            ) == nil else {
                throw PublishingError.invalidProviderSettings
            }
        }
    }

    func pinterestBoards(for accountID: AccountID) async throws -> [PinterestBoard] {
        var request = URLRequest(url: configuration.apiURL(path: "integrations/function"))
        request.httpMethod = "POST"
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "name": "boards",
            "id": accountID.rawValue,
            "data": NSNull()
        ], options: [.sortedKeys])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let (data, response) = try await transport.send(request)
        guard (200...299).contains(response.statusCode) else { throw PublishingError.rejected }
        return try PublishingWire.pinterestBoards(data)
    }

    func tiktokCapabilities(for accountID: AccountID) async throws -> TikTokCapabilities {
        var request = URLRequest(url: configuration.apiURL(path: "integrations/function"))
        request.httpMethod = "POST"
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "name": "creatorInfo",
            "id": accountID.rawValue,
            "data": NSNull()
        ], options: [.sortedKeys])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let (data, response) = try await transport.send(request)
        guard (200...299).contains(response.statusCode) else { throw PublishingError.rejected }
        let info: TikTokCreatorInfoDTO
        do {
            info = try JSONDecoder().decode(TikTokCreatorInfoDTO.self, from: data)
        } catch {
            throw PublishingError.invalidResponse
        }
        guard info.canPost,
              !info.creatorNickname.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              info.maximumVideoDurationSeconds > 0,
              !info.privacyLevelOptions.isEmpty else {
            throw PublishingError.invalidProviderSettings
        }
        let privacyOptions = info.privacyLevelOptions.compactMap(TikTokPrivacy.init(rawValue:))
        guard !privacyOptions.isEmpty,
              Set(privacyOptions).count == privacyOptions.count else {
            throw PublishingError.invalidResponse
        }
        let username = info.creatorUsername?.trimmingCharacters(in: .whitespacesAndNewlines)
        return TikTokCapabilities(
            creatorNickname: info.creatorNickname,
            creatorUsername: username?.isEmpty == false ? username : nil,
            privacyOptions: privacyOptions,
            commentsAllowed: !info.commentDisabled,
            duetAllowed: !info.duetDisabled,
            stitchAllowed: !info.stitchDisabled,
            maximumVideoDurationSeconds: info.maximumVideoDurationSeconds
        )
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
                body = try PublishingWire.post(text: draft.text, destination: destination, media: media, date: now(),
                                               firstComment: draft.firstComment)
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

    func history(in window: PublicationWindow) async throws -> PublicationSnapshot {
        var components = URLComponents(url: configuration.apiURL(path: "posts"), resolvingAgainstBaseURL: false)!
        let formatter = ISO8601DateFormatter()
        components.queryItems = [
            URLQueryItem(name: "startDate", value: formatter.string(from: window.start)),
            URLQueryItem(name: "endDate", value: formatter.string(from: window.end))
        ]
        let (data, response) = try await transport.send(URLRequest(url: components.url!))
        guard response.statusCode == 200 else { throw PublishingError.rejected }
        return try PublishingWire.history(
            data,
            window: window,
            observedAt: now(),
            configuration: configuration
        )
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

    static func accounts(_ data: Data, configuration: SessionConfiguration) throws -> [ConnectedAccount] {
        let envelope = try JSONDecoder().decode(AccountsDTO.self, from: data)
        var seen = Set<String>()
        return try envelope.integrations.compactMap { value in
            guard validIdentifier(value.id), seen.insert(value.id).inserted else { throw PublishingError.invalidResponse }
            guard let provider = provider(value.identifier) else { return nil }
            guard !value.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw PublishingError.invalidResponse }
            let availability: AccountAvailability = value.disabled || value.inBetweenSteps
                ? .unavailable(reason: "Finish connecting this account in Post0.")
                : value.refreshNeeded ? .reconnectRequired : .ready
            return ConnectedAccount(
                id: try AccountID(value.id),
                provider: provider,
                displayName: value.name,
                profileImageURL: safeProfileImageURL(value.picture, configuration: configuration),
                availability: availability
            )
        }
    }

    static func safeProfileImageURL(_ value: String?, configuration: SessionConfiguration) -> URL? {
        guard let value, !value.isEmpty else { return nil }
        let url: URL?
        if value.hasPrefix("/") && !value.hasPrefix("//") {
            url = URL(string: value, relativeTo: configuration.frontendBaseURL)?.absoluteURL
        } else {
            url = URL(string: value)
        }
        guard let url,
              url.user == nil,
              url.password == nil,
              url.fragment == nil,
              url.host?.isEmpty == false,
              url.scheme == "https" || (url.scheme == "http" && configuration.trustsFrontend(url)) else {
            return nil
        }
        return url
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

    static func post(text: PostText, destination: Destination, media: UploadedMedia, date: Date,
                     firstComment: PostText? = nil) throws -> Data {
        let settings: [String: Any]
        switch destination.configuration {
        case .instagram(let value):
            var instagram: [String: Any] = ["post_type": "post"]
            if value.trialReel {
                instagram["is_trial_reel"] = true
                instagram["graduation_strategy"] = "MANUAL"
            }
            if !value.collaborators.isEmpty {
                instagram["collaborators"] = value.collaborators.map { ["label": $0] }
            }
            settings = instagram
        case .youtube(let value):
            settings = ["title": value.title.rawValue, "type": value.visibility.rawValue,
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
        case .facebook(let value):
            settings = value.title.map { ["post_type": "post", "title": $0] } ?? ["post_type": "post"]
        case .threads, .linkedin:
            settings = [:]
        case .x(let value):
            settings = ["post_type": "post", "who_can_reply_post": value.whoCanReply.rawValue]
        case .pinterest(let value):
            settings = value.title.map { ["board": value.board.id, "title": $0] } ?? ["board": value.board.id]
        }
        var value: [[String: Any]] = [["content": text.value, "image": [["id": media.id, "path": media.path]]]]
        if let firstComment, destination.account.provider.supportsFirstComment {
            value.append(["content": firstComment.value, "image": [[String: Any]]()])
        }
        return try JSONSerialization.data(withJSONObject: [
            "type": "now", "shortLink": false, "date": ISO8601DateFormatter().string(from: date), "tags": [],
            "posts": [["integration": ["id": destination.account.id.rawValue],
                       "value": value,
                       "settings": settings]]
        ], options: [.sortedKeys])
    }

    static func pinterestBoards(_ data: Data) throws -> [PinterestBoard] {
        let values: [PinterestBoardDTO]
        do {
            values = try JSONDecoder().decode([PinterestBoardDTO].self, from: data)
        } catch {
            throw PublishingError.invalidResponse
        }
        return try values.map { value in
            do {
                return try PinterestBoard(id: value.id, name: value.name)
            } catch {
                throw PublishingError.invalidResponse
            }
        }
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
            guard let rowProvider = provider(row.n.pi),
                  row.n.i == account.rawValue, rowProvider == providers[account], results[account] == nil else {
                throw PublishingError.invalidResponse
            }
            let id = try PostID(row.i)
            switch row.s {
            case "QUEUE": results[account] = .processing(id)
            case "PUBLISHED": results[account] = .published(id)
            case "ERROR":
                if let failureCode = row.f.flatMap(ProviderFailureCode.init(rawValue:)) {
                    results[account] = failureCode.failure(for: rowProvider, postID: id)
                } else {
                    results[account] = .failed(postID: id, reason: "The platform could not publish this post. Review it in Post0.", recovery: .inspectStatus)
                }
            default: throw PublishingError.invalidResponse
            }
        }
        return results
    }
    static func history(
        _ data: Data,
        window: PublicationWindow,
        observedAt: Date,
        configuration: SessionConfiguration
    ) throws -> PublicationSnapshot {
        let payload = try JSONDecoder().decode(HistoryCalendarDTO.self, from: data)
        var omitted = payload.p.reduce(into: 0) { count, value in
            if value.value == nil { count += 1 }
        }
        var candidates: [HistoryCandidate] = []

        for lossyRow in payload.p {
            guard let row = lossyRow.value else { continue }
            guard validIdentifier(row.i), validIdentifier(row.n.i),
                  let publishTime = parseDate(row.d) else {
                omitted += 1
                continue
            }
            guard row.s != "DRAFT" else { continue }
            guard window.contains(publishTime) else { continue }

            let postID = try PostID(row.i)
            let accountID = try AccountID(row.n.i)
            let channelName = safePlainText(row.n.n, limit: 80)
            let platform: PublicationPlatform
            if let provider = provider(row.n.pi) {
                platform = .supported(provider)
            } else {
                let label = safePlainText(row.n.pi, limit: 40)
                platform = .other(label: label.isEmpty ? "Other" : label)
            }
            let preview = safePlainText(row.c, limit: 160)
            candidates.append(HistoryCandidate(
                id: postID,
                channel: PublicationChannel(
                    id: accountID,
                    name: channelName.isEmpty ? accountID.rawValue : channelName,
                    platform: platform,
                    picture: safeProfileImageURL(row.n.p, configuration: configuration)
                ),
                preview: preview.isEmpty ? "Post \(postID.rawValue)" : preview,
                publishTime: publishTime,
                rawState: row.s,
                isRecurring: row.iv != nil || row.ad != nil,
                failureCode: provider(row.n.pi) == .tiktok
                    ? row.f.flatMap(ProviderFailureCode.init(rawValue:))?.rawValue
                    : nil
            ))
        }

        var rows: [PublicationRow] = []
        for group in Dictionary(grouping: candidates, by: \.id).values {
            guard let first = group.first else { continue }
            let channelConflict = group.contains { $0.channel != first.channel }
            let contentConflict = group.contains { $0.preview != first.preview || $0.rawState != first.rawState || $0.failureCode != first.failureCode }
            let recurring = group.contains(where: \.isRecurring)
            if channelConflict || contentConflict || (group.count > 1 && !recurring && !group.allSatisfy({ $0 == first })) {
                omitted += group.count
                continue
            }

            let representative: HistoryCandidate
            if recurring {
                representative = group
                    .filter { $0.publishTime <= observedAt }
                    .max(by: { $0.publishTime < $1.publishTime })
                    ?? group.min(by: { $0.publishTime < $1.publishTime })!
            } else {
                representative = first
            }
            let status = recurring
                ? PublicationStatus.unknown(.recurringProjection)
                : publicationStatus(representative.rawState, publishTime: representative.publishTime, observedAt: observedAt)
            rows.append(PublicationRow(
                id: representative.id,
                channel: representative.channel,
                preview: representative.preview,
                publishTime: representative.publishTime,
                status: status,
                isRecurring: recurring,
                failureCode: representative.rawState == "ERROR" ? representative.failureCode : nil
            ))
        }

        if !payload.p.isEmpty, rows.isEmpty, omitted > 0, candidates.isEmpty || omitted >= candidates.count {
            throw PublishingError.invalidResponse
        }
        rows.sort {
            if $0.publishTime != $1.publishTime { return $0.publishTime > $1.publishTime }
            return $0.id.rawValue < $1.id.rawValue
        }
        return PublicationSnapshot(
            window: window,
            observedAt: observedAt,
            rows: rows,
            omittedInvalidRowCount: omitted
        )
    }

    private static func publicationStatus(
        _ rawState: String,
        publishTime: Date,
        observedAt: Date
    ) -> PublicationStatus {
        switch rawState {
        case "QUEUE":
            publishTime > observedAt ? .pending(scheduledFor: publishTime) : .processing
        case "PUBLISHED": .published
        case "ERROR": .failed
        default: .unknown(.unrecognizedState)
        }
    }

    private static func parseDate(_ value: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return fractional.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }

    static func safePlainText(_ value: String?, limit: Int) -> String {
        guard var result = value else { return "" }
        for pattern in ["(?is)<script\\b[^>]*>.*?</script\\s*>", "(?is)<style\\b[^>]*>.*?</style\\s*>"] {
            result = result.replacingOccurrences(of: pattern, with: " ", options: .regularExpression)
        }
        result = result.replacingOccurrences(of: "(?s)<[^>]*>", with: " ", options: .regularExpression)
        result = decodeEntities(result)
        let bidiControls = CharacterSet(charactersIn: "\u{061C}\u{200E}\u{200F}\u{202A}\u{202B}\u{202C}\u{202D}\u{202E}\u{2066}\u{2067}\u{2068}\u{2069}")
        result = String(result.unicodeScalars.reduce(into: String.UnicodeScalarView()) { sanitized, scalar in
            if bidiControls.contains(scalar) { return }
            sanitized.append(CharacterSet.controlCharacters.contains(scalar) ? UnicodeScalar(32)! : scalar)
        })
        result = result.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return String(result.prefix(limit))
    }

    private static func decodeEntities(_ value: String) -> String {
        var result = value
        for (entity, replacement) in [
            ("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"),
            ("&quot;", "\""), ("&#39;", "'"), ("&apos;", "'"), ("&nbsp;", " ")
        ] {
            result = result.replacingOccurrences(of: entity, with: replacement, options: .caseInsensitive)
        }
        let expression = try! NSRegularExpression(pattern: "&#(x[0-9a-fA-F]+|[0-9]+);")
        let matches = expression.matches(in: result, range: NSRange(result.startIndex..., in: result)).reversed()
        for match in matches {
            guard let range = Range(match.range(at: 1), in: result) else { continue }
            let token = String(result[range])
            let number = token.first == "x" || token.first == "X"
                ? UInt32(token.dropFirst(), radix: 16)
                : UInt32(token, radix: 10)
            guard let number, let scalar = UnicodeScalar(number),
                  !CharacterSet.controlCharacters.contains(scalar) else { continue }
            if let wholeRange = Range(match.range, in: result) {
                result.replaceSubrange(wholeRange, with: String(scalar))
            }
        }
        return result
    }
}

private struct AccountsDTO: Decodable { let integrations: [AccountDTO] }
private struct AccountDTO: Decodable {
    let id: String
    let identifier: String
    let name: String
    let picture: String?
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
    let f: String?
    let n: CalendarAccountDTO
}
private struct CalendarAccountDTO: Decodable { let i: String; let pi: String }
private struct LossyDecodable<Value: Decodable>: Decodable {
    let value: Value?
    init(from decoder: Decoder) throws { value = try? Value(from: decoder) }
}
private struct HistoryCalendarDTO: Decodable { let p: [LossyDecodable<HistoryCalendarPostDTO>] }
private struct HistoryCalendarPostDTO: Decodable {
    let i: String
    let c: String?
    let d: String
    let s: String
    let f: String?
    let n: HistoryCalendarAccountDTO
    let iv: Int?
    let ad: String?
}
private struct HistoryCalendarAccountDTO: Decodable {
    let i: String
    let pi: String
    let n: String?
    let p: String?
}
private struct HistoryCandidate: Equatable {
    let id: PostID
    let channel: PublicationChannel
    let preview: String
    let publishTime: Date
    let rawState: String
    let isRecurring: Bool
    let failureCode: String?
}
private struct PinterestBoardDTO: Decodable {
    let id: String
    let name: String
}

private struct TikTokCreatorInfoDTO: Decodable {
    let creatorNickname: String
    let creatorUsername: String?
    let privacyLevelOptions: [String]
    let commentDisabled: Bool
    let duetDisabled: Bool
    let stitchDisabled: Bool
    let maximumVideoDurationSeconds: Int
    let canPost: Bool

    enum CodingKeys: String, CodingKey {
        case creatorNickname = "creator_nickname"
        case creatorUsername = "creator_username"
        case privacyLevelOptions = "privacy_level_options"
        case commentDisabled = "comment_disabled"
        case duetDisabled = "duet_disabled"
        case stitchDisabled = "stitch_disabled"
        case maximumVideoDurationSeconds = "max_video_post_duration_sec"
        case canPost = "can_post"
    }
}
