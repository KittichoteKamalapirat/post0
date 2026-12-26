import AVFoundation
import UIKit
import CryptoKit
import Foundation

enum PublishingError: LocalizedError, Equatable {
    case invalidResponse
    case invalidMedia
    case invalidProviderSettings
    case subscriptionRequired
    case rejected
    case unknownAccount

    var errorDescription: String? {
        switch self {
        case .invalidProviderSettings:
            "TikTok's current account permissions do not allow these settings or this video duration."
        case .invalidMedia:
            "Post0 could not verify the uploaded media."
        case .subscriptionRequired:
            "You’ve reached the posting limit for this month."
        case .rejected:
            "Post0 rejected the request."
        case .unknownAccount, .invalidResponse:
            "Post0 returned an invalid response."
        }
    }
}

struct PinterestBoard: Decodable, Identifiable, Sendable {
    let id: String
    let name: String
}

struct UploadedMedia: Equatable, Sendable {
    var coverMilliseconds: Int?
    var pinCover: UploadedFile? = nil
    let local: LocalMedia
    let files: [UploadedFile]
}

struct UploadedFile: Equatable, Sendable, Codable {
    let id: String
    let path: String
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
    private var pinCovers: [String: UploadedFile] = [:]
    private var receipts: [URL: UploadedFile] = [:]
    private var sessionGeneration = UUID()

    convenience init(session: Post0Session) {
        self.init(configuration: session.configuration, transport: session)
    }

    init(configuration: SessionConfiguration, transport: any PublishingTransport, now: @escaping () -> Date = Date.init) {
        self.configuration = configuration
        self.transport = transport
        self.now = now
    }

    func accounts() async throws -> [ConnectedAccount] {
        let (data, response) = try await transport.send(URLRequest(url: configuration.apiURL(path: "integrations/list"), cachePolicy: .reloadIgnoringLocalCacheData))
        guard response.statusCode == 200 else { throw PublishingError.rejected }
        let accounts = try PublishingWire.accounts(data, configuration: configuration)
        providers = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id, $0.provider) })
        return accounts
    }

    func identityScope() async throws -> String {
        let (data, response) = try await transport.send(URLRequest(url: configuration.apiURL(path: "user/self"), cachePolicy: .reloadIgnoringLocalCacheData))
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

    func savedFiles(for media: LocalMedia) -> [UploadedFile]? {
        let files = media.fileURLs.compactMap { receipts[$0] }
        return files.count == media.files.count ? files : nil
    }

    func reuse(_ files: [UploadedFile], for media: LocalMedia) {
        guard files.count == media.files.count else { return }
        for (url, file) in zip(media.fileURLs, files) {
            guard URL(string: file.path)?.pathExtension.lowercased() == "mp4" ||
                ["jpeg", "jpg"].contains(URL(string: file.path)?.pathExtension.lowercased() ?? "") else { continue }
            receipts[url] = file
        }
    }

    func upload(video: LocalVideo,
                progress: @escaping @MainActor @Sendable (Double) -> Void = { _ in }) async throws -> UploadedMedia {
        let generation = sessionGeneration
        let total = Double(video.byteCount)
        var sent: Int64 = 0
        var files: [UploadedFile] = []
        for file in video.files {
            try Task.checkCancellation()
            if let cached = receipts[file.url] {
                files.append(cached)
            } else {
                let offset = Double(sent)
                let receipt = try await upload(file: file, generation: generation) { fraction in
                    progress((offset + fraction * Double(file.byteCount)) / total)
                }
                guard generation == sessionGeneration else { throw CancellationError() }
                receipts[file.url] = receipt
                files.append(receipt)
            }
            sent += file.byteCount
            progress(Double(sent) / total)
        }
        guard Set(files.map(\.id)).count == files.count else { throw PublishingError.invalidMedia }
        return UploadedMedia(local: video, files: files)
    }

    private func upload(file: LocalMedia.File, generation: UUID,
                        progress: @escaping @MainActor @Sendable (Double) -> Void) async throws -> UploadedFile {
        let preparation = Task.detached { try MultipartMedia.create(file: file) }
        let body = try await withTaskCancellationHandler {
            try await preparation.value
        } onCancel: { preparation.cancel() }
        defer { body.remove() }
        try Task.checkCancellation()
        guard generation == sessionGeneration else { throw CancellationError() }
        var request = URLRequest(url: configuration.apiURL(path: "media/upload-server"))
        request.httpMethod = "POST"
        request.setValue("multipart/form-data; boundary=\(body.boundary)", forHTTPHeaderField: "Content-Type")
        request.setValue(String(body.byteCount), forHTTPHeaderField: "Content-Length")
        let (data, response) = try await transport.upload(request, fromFile: body.fileURL, progress: progress)
        guard (200...299).contains(response.statusCode) else { throw PublishingError.rejected }
        return try PublishingWire.receipt(data, isPhoto: file.isPhoto, configuration: configuration)
    }

    func pinterestBoards(for account: AccountID) async throws -> [PinterestBoard] {
        var request = URLRequest(url: configuration.apiURL(path: "integrations/function"))
        request.httpMethod = "POST"
        request.httpBody = try JSONEncoder().encode(["name": "boards", "id": account.rawValue])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let (data, response) = try await transport.send(request)
        guard response.statusCode == 200 || response.statusCode == 201 else { throw PublishingError.rejected }
        return try JSONDecoder().decode([PinterestBoard].self, from: data)
    }

    private func pinCover(for video: LocalMedia) async throws -> UploadedFile {
        let generation = sessionGeneration
        let generator = AVAssetImageGenerator(asset: AVURLAsset(url: video.fileURL))
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: 1920, height: 1920)
        let frame = try await generator.image(at: .zero).image
        guard let jpeg = UIImage(cgImage: frame).jpegData(compressionQuality: 0.9) else { throw PublishingError.invalidMedia }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg")
        defer { try? FileManager.default.removeItem(at: url) }
        try jpeg.write(to: url, options: .completeFileProtection)
        let file = LocalMedia.File(url: url, byteCount: Int64(jpeg.count), width: frame.width, height: frame.height)
        return try await upload(file: file, generation: generation) { _ in }
    }

    func creatorInfo(for account: AccountID) async throws -> TikTokCreatorInfoDTO {
        var request = URLRequest(url: configuration.apiURL(path: "integrations/function"))
        request.httpMethod = "POST"
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "name": "creatorInfo",
            "id": account.rawValue,
            "data": NSNull()
        ], options: [.sortedKeys])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let (data, response) = try await transport.send(request)
        guard (200...299).contains(response.statusCode),
              let info = try? JSONDecoder().decode(TikTokCreatorInfoDTO.self, from: data),
              info.canPost else { throw PublishingError.invalidProviderSettings }
        return info
    }

    func validateProviderRequirements(for draft: DraftPost) async throws {
        for destination in draft.destinations {
            guard case .tiktok(let settings) = destination.configuration else { continue }
            guard !settings.inbox else { continue }
            let info = try await creatorInfo(for: destination.account.id)
            guard info.privacyLevelOptions.contains(settings.privacy.rawValue),
                  !settings.allowComments || !info.commentDisabled else {
                throw PublishingError.invalidProviderSettings
            }
            if !draft.video.isPhoto {
                guard !settings.allowDuet || info.duetDisabled == false,
                      !settings.allowStitch || info.stitchDisabled == false,
                      let maximum = info.maximumVideoDurationSeconds,
                      draft.video.durationSeconds <= Double(maximum) else {
                    throw PublishingError.invalidProviderSettings
                }
            }
        }
    }

    func publish(draft: DraftPost, media: UploadedMedia, sourceDraft: DraftReference? = nil,
                 onEvent: (PublishEvent) -> Void = { _ in }) async throws -> [AccountID: DestinationState] {
        let accounts = draft.destinations.map { $0.account.id }
        for destination in draft.destinations {
            providers[destination.account.id] = destination.account.provider
        }
        if Task.isCancelled {
            return Dictionary(uniqueKeysWithValues: accounts.map { account in
                onEvent(.cancelled(account))
                return (account, .cancelled)
            })
        }
        let body: Data
        do {
            guard media.local == draft.video, media.files.count == draft.video.files.count else { throw PublishingError.invalidMedia }
            var media = media
            media.coverMilliseconds = draft.coverMilliseconds
            if !draft.video.isPhoto, let video = media.files.first,
               draft.destinations.contains(where: { $0.account.provider == .pinterest }) {
                if pinCovers[video.id] == nil {
                    let generation = sessionGeneration
                    let cover = try await pinCover(for: draft.video)
                    guard generation == sessionGeneration else { throw CancellationError() }
                    pinCovers[video.id] = cover
                }
                media.pinCover = pinCovers[video.id]
            }
            body = try PublishingWire.batch(text: draft.text, destinations: draft.destinations,
                                            media: media, date: draft.scheduledFor ?? now(), scheduled: draft.scheduledFor != nil, sourceDraft: sourceDraft)
        } catch {
            return Dictionary(uniqueKeysWithValues: accounts.map { account in
                onEvent(.failed(account, "Review the media and platform settings.", .editDraft))
                return (account, .failed(postID: nil, reason: "Review the media and platform settings.", recovery: .editDraft))
            })
        }
        for account in accounts { onEvent(.submissionStarted(account)) }
        var request = URLRequest(url: configuration.apiURL(path: "post0/video-batches"))
        request.httpMethod = "POST"
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let payload = (try? JSONSerialization.jsonObject(with: body) as? [String: Any])?["posts"]
        let stablePosts = (try? JSONSerialization.data(withJSONObject: payload ?? [], options: [.sortedKeys])) ?? body
        let scheduleKey = draft.scheduledFor.map { ISO8601DateFormatter().string(from: $0) } ?? "now"
        let identity = sourceDraft.map { "draft:\($0.id):\($0.version)" } ?? draft.video.id.rawValue
        let digest = SHA256.hash(data: Data((identity + scheduleKey).utf8) + stablePosts)
        request.setValue(digest.map { String(format: "%02x", $0) }.joined(), forHTTPHeaderField: "Idempotency-Key")
        do {
            let (data, response) = try await transport.send(request)
            if (200...299).contains(response.statusCode) {
                let accepted = try PublishingWire.acceptanceBatch(data, accounts: accounts)
                for (account, post) in accepted { onEvent(.accepted(account, post)) }
                return accepted.mapValues { .accepted($0) }
            }
            if response.statusCode == 409, sourceDraft != nil { throw DraftSyncError.stale }
            if response.statusCode == 402 { throw PublishingError.subscriptionRequired }
            if [400, 401, 403, 404, 405, 413, 415, 422, 429].contains(response.statusCode) {
                let (recovery, reason): (FailureRecovery, String) = switch response.statusCode {
                case 401: (.signIn, "Sign in again to publish this post.")
                case 403: (.inspectStatus, "Check your workspace permissions and connected channels.")
                case 404: (.reconnect, "Check that the channels still belong to this workspace.")
                case 413: (.editDraft, "Choose a smaller file and try again.")
                case 415: (.editDraft, "Choose an MP4 video or JPEG photos.")
                case 429: (.retrySafe, "Too many requests. Wait a moment before trying again.")
                default: (.editDraft, "Review your media, caption and channel settings before trying again.")
                }
                return Dictionary(uniqueKeysWithValues: accounts.map { account in
                    onEvent(.failed(account, reason, recovery))
                    return (account, .failed(postID: nil, reason: reason, recovery: recovery))
                })
            }
        } catch DraftSyncError.stale {
            throw DraftSyncError.stale
        } catch PublishingError.subscriptionRequired {
            throw PublishingError.subscriptionRequired
        } catch SessionError.authenticationRequired {
            return Dictionary(uniqueKeysWithValues: accounts.map { account in
                onEvent(.failed(account, "Sign in to Post0 again.", .signIn))
                return (account, .failed(postID: nil, reason: "Sign in to Post0 again.", recovery: .signIn))
            })
        } catch {}
        return Dictionary(uniqueKeysWithValues: accounts.map { account in
            onEvent(.outcomeUnknown(account, nil))
            return (account, .outcomeUnknown(postID: nil))
        })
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

    func clearSessionData(accounts: [ConnectedAccount] = []) {
        providers = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id, $0.provider) })
        sessionGeneration = UUID()
        receipts.removeAll()
        pinCovers.removeAll()
    }
}

enum PublishingWire {
    static func validIdentifier(_ value: String) -> Bool {
        !value.isEmpty && value.count <= 256 && value.trimmingCharacters(in: .whitespacesAndNewlines) == value &&
            value.unicodeScalars.allSatisfy { !CharacterSet.controlCharacters.contains($0) }
    }

    static func accounts(_ data: Data, configuration: SessionConfiguration) throws -> [ConnectedAccount] {
        let envelope = try JSONDecoder().decode(AccountsDTO.self, from: data)
        var seen = Set<String>()
        return try envelope.integrations.compactMap { value in
            guard validIdentifier(value.id), seen.insert(value.id).inserted else { throw PublishingError.invalidResponse }
            guard let provider = Provider(integrationIdentifier: value.identifier) else { return nil }
            guard !value.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw PublishingError.invalidResponse }
            let availability: AccountAvailability = value.inBetweenSteps
                ? .unavailable(reason: "Finish connecting this account in Post0.")
                : value.disabled ? .paused : value.refreshNeeded ? .reconnectRequired : .ready
            return ConnectedAccount(
                id: try AccountID(value.id),
                provider: provider,
                displayName: value.name,
                handle: value.display,
                profileImageURL: safeProfileImageURL(value.picture, configuration: configuration),
                availability: availability,
                needsDisplayName: value.needsDisplayName ?? false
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

    static func receipt(_ data: Data, isPhoto: Bool, configuration: SessionConfiguration) throws -> UploadedFile {
        let value = try JSONDecoder().decode(ReceiptDTO.self, from: data)
        guard validIdentifier(value.id), let url = URL(string: value.path),
              url.user == nil, url.password == nil, url.fragment == nil,
              (isPhoto ? ["jpg", "jpeg"] : ["mp4"]).contains(url.pathExtension.lowercased()),
              !url.path.split(separator: "/").contains(".."),
              (url.scheme == "https" && url.host?.isEmpty == false) ||
                (url.scheme == "http" && configuration.trustsFrontend(url)) ||
                (url.scheme == nil && value.path.hasPrefix("/") && !value.path.hasPrefix("//")) else {
            throw PublishingError.invalidMedia
        }
        return UploadedFile(id: value.id, path: value.path)
    }

    static func post(text: PostText, destination: Destination, media: UploadedMedia, date: Date) throws -> Data {
        var files = media.files
        var useVideoCover = false
        let settings: [String: Any]
        switch destination.configuration {
        case .pinterest(let board, let title, let link):
            guard !board.isEmpty else { throw PublishingError.invalidProviderSettings }
            if !media.local.isPhoto {
                guard let cover = media.pinCover else { throw PublishingError.invalidMedia }
                files.append(cover)
            }
            var pin = ["board": board]
            pin["title"] = title
            pin["link"] = link
            settings = pin
        case .instagram, .facebook:
            useVideoCover = destination.account.provider == .instagram
            settings = ["post_type": "post"]
        case .threads:
            settings = [:]
        case .linkedin:
            settings = ["post_as_images_carousel": false]
        case .x:
            settings = ["who_can_reply_post": "everyone"]
        case .youtube(let value):
            settings = ["title": try value.title ?? text.youtubeTitle(), "type": value.visibility.rawValue,
                        "selfDeclaredMadeForKids": value.madeForKids ? "yes" : "no"]
        case .tiktok(let value):
            if value.inbox {
                settings = ["content_posting_method": "UPLOAD", "duet": false, "stitch": false,
                            "comment": false, "brand_content_toggle": false, "brand_organic_toggle": false,
                            "disclose": false, "video_made_with_ai": false, "autoAddMusic": "no"]
                break
            }
            useVideoCover = true
            guard !value.brandedContent || value.privacy != .selfOnly,
                  value.discloseCommercialContent == (value.brandedContent || value.yourBrand) else {
                throw PublishingError.invalidResponse
            }
            settings = ["content_posting_method": "DIRECT_POST", "privacy_level": value.privacy.rawValue,
                        "duet": !media.local.isPhoto && value.allowDuet, "stitch": !media.local.isPhoto && value.allowStitch,
                        "comment": value.allowComments,
                        "brand_content_toggle": value.brandedContent, "brand_organic_toggle": value.yourBrand,
                        "disclose": value.discloseCommercialContent, "video_made_with_ai": value.aiGenerated,
                        "autoAddMusic": media.local.isPhoto && value.autoAddMusic ? "yes" : "no"]
        }
        var images: [[String: Any]] = files.map { ["id": $0.id, "path": $0.path] }
        if useVideoCover, let timestamp = media.coverMilliseconds {
            guard images.count == 1, !media.local.isPhoto, timestamp >= 0,
                  Double(timestamp) < media.local.durationSeconds * 1000 else { throw PublishingError.invalidMedia }
            images[0]["thumbnailTimestamp"] = timestamp
        }
        return try JSONSerialization.data(withJSONObject: [
            "type": "now", "shortLink": false, "date": ISO8601DateFormatter().string(from: date), "tags": [],
            "posts": [["integration": ["id": destination.account.id.rawValue],
                       "value": [["content": text.value, "image": images]],
                       "settings": settings]]
        ], options: [.sortedKeys])
    }

    static func acceptance(_ data: Data, account: AccountID) throws -> PostID {
        let results = try JSONDecoder().decode([AcceptanceDTO].self, from: data)
        guard results.count == 1, let value = results.first, value.integration == account.rawValue,
              validIdentifier(value.postId) else { throw PublishingError.invalidResponse }
        return try PostID(value.postId)
    }

    static func batch(text: PostText, destinations: [Destination], media: UploadedMedia,
                      date: Date, scheduled: Bool = false, sourceDraft: DraftReference? = nil) throws -> Data {
        var posts: [[String: Any]] = []
        for destination in destinations {
            let data = try post(text: text, destination: destination, media: media, date: date)
            guard let body = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let entries = body["posts"] as? [[String: Any]], entries.count == 1 else {
                throw PublishingError.invalidResponse
            }
            posts.append(entries[0])
        }
        var payload: [String: Any] = [
            "type": scheduled ? "schedule" : "now", "shortLink": false,
            "date": ISO8601DateFormatter().string(from: date), "tags": [], "posts": posts
        ]
        if let sourceDraft { payload["sourceDraft"] = ["id": sourceDraft.id, "version": sourceDraft.version] }
        return try JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys])
    }

    static func acceptanceBatch(_ data: Data, accounts: [AccountID]) throws -> [AccountID: PostID] {
        let results = try JSONDecoder().decode([AcceptanceDTO].self, from: data)
        guard results.count == accounts.count else { throw PublishingError.invalidResponse }
        let expected = Set(accounts.map(\.rawValue))
        var accepted: [AccountID: PostID] = [:]
        for result in results {
            guard expected.contains(result.integration), validIdentifier(result.postId),
                  let account = accounts.first(where: { $0.rawValue == result.integration }),
                  accepted[account] == nil else { throw PublishingError.invalidResponse }
            accepted[account] = try PostID(result.postId)
        }
        return accepted
    }

    static func statuses(_ data: Data, expected: [AccountID: PostID], providers: [AccountID: Provider]) throws -> [AccountID: DestinationState] {
        let payload = try JSONDecoder().decode(CalendarDTO.self, from: data)
        guard Set(expected.values).count == expected.count else { throw PublishingError.invalidResponse }
        let accountsByPost = Dictionary(uniqueKeysWithValues: expected.map { ($0.value.rawValue, $0.key) })
        var results: [AccountID: DestinationState] = [:]
        for row in payload.p {
            guard validIdentifier(row.i), validIdentifier(row.n.i) else { throw PublishingError.invalidResponse }
            guard let account = accountsByPost[row.i] else { continue }
            guard row.n.i == account.rawValue, Provider(integrationIdentifier: row.n.pi) == providers[account], results[account] == nil else {
                throw PublishingError.invalidResponse
            }
            let id = try PostID(row.i)
            switch row.s {
            case "QUEUE": results[account] = .processing(id)
            case "PUBLISHED": results[account] = .published(id)
            case "ERROR": results[account] = .failed(postID: id, reason: "The platform could not publish this post. Review it in Post0.", recovery: .inspectStatus)
            case "BLOCKED": results[account] = .failed(postID: id, reason: "Post0 held this post because Pro access was inactive or could not be verified.", recovery: .inspectStatus)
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
            if let provider = Provider(integrationIdentifier: row.n.pi) {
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
                isNativeSchedule: row.cm == "POST0",
                canEditSchedule: row.canEditSchedule,
                postURL: publishedURL(row.u, platform: platform),
                previewURL: safeProfileImageURL(row.thumbnailPath, configuration: configuration)
                    ?? safeProfileImageURL(row.mediaPath, configuration: configuration),
                mediaCount: row.mediaCount ?? (row.mediaPath == nil ? 0 : 1),
                hasVideo: URL(string: row.mediaPath ?? "")?.pathExtension.lowercased() == "mp4",
                batch: row.b ?? row.g
            ))
        }

        var rows: [PublicationRow] = []
        for group in Dictionary(grouping: candidates, by: \.id).values {
            guard let first = group.first else { continue }
            let channelConflict = group.contains { $0.channel != first.channel }
            let contentConflict = group.contains { $0.preview != first.preview || $0.rawState != first.rawState }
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
                isNativeSchedule: representative.isNativeSchedule,
                canEditSchedule: representative.canEditSchedule,
                postURL: status == .published ? representative.postURL : nil,
                previewURL: representative.previewURL,
                mediaCount: representative.mediaCount,
                hasVideo: representative.hasVideo,
                batch: representative.batch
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

    // TikTok can return a profile or inbox URL before a public post exists.
    static func publishedURL(_ raw: String?, platform: PublicationPlatform) -> URL? {
        guard case .supported(let provider) = platform, let raw,
              let url = URL(string: raw, encodingInvalidCharacters: false),
              url.scheme == "https", url.user == nil, url.password == nil,
              url.port == nil, let host = url.host?.lowercased() else { return nil }
        let path = url.path(percentEncoded: true)
        switch provider {
        case .pinterest:
            guard ["www.pinterest.com", "pinterest.com"].contains(host),
                  path.range(of: #"^/pin/[0-9]+/?$"#, options: .regularExpression) != nil else { return nil }
        case .instagram:
            guard ["www.instagram.com", "instagram.com"].contains(host),
                  path.range(of: #"^/(p|reel|tv)/[A-Za-z0-9_-]+/?$"#, options: .regularExpression) != nil else { return nil }
        case .tiktok:
            guard ["www.tiktok.com", "tiktok.com", "m.tiktok.com"].contains(host),
                  path.range(of: #"^/@[A-Za-z0-9_.-]+/(video|photo)/[0-9]+/?$"#, options: .regularExpression) != nil else { return nil }
        case .facebook:
            guard ["www.facebook.com", "facebook.com", "m.facebook.com"].contains(host) else { return nil }
            if path == "/permalink.php" || path == "/story.php" {
                let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
                let ids = query.filter { $0.name == "story_fbid" }
                guard ids.count == 1, let id = ids.first?.value,
                      id.range(of: #"^(pfbid)?[A-Za-z0-9]+$"#, options: .regularExpression) != nil else { return nil }
            } else {
                guard path.range(of: #"^/(reel/[0-9]+|[A-Za-z0-9_.-]+/(posts|videos)/[A-Za-z0-9_-]+)/?$"#,
                                 options: .regularExpression) != nil else { return nil }
            }
        case .threads:
            guard ["www.threads.net", "threads.net", "www.threads.com", "threads.com"].contains(host),
                  path.range(of: #"^/@[A-Za-z0-9_.-]+/post/[A-Za-z0-9_-]+/?$"#, options: .regularExpression) != nil else { return nil }
        case .linkedin:
            guard ["www.linkedin.com", "linkedin.com"].contains(host),
                  path.range(of: #"^/(embed/)?feed/update/urn:li:(activity|share|ugcPost):[0-9]+/?$"#,
                             options: .regularExpression) != nil else { return nil }
        case .x:
            guard ["x.com", "www.x.com", "twitter.com", "www.twitter.com"].contains(host),
                  path.range(of: #"^/[A-Za-z0-9_]+/status/[0-9]+/?$"#, options: .regularExpression) != nil else { return nil }
        case .youtube:
            if host == "youtu.be" {
                guard path.range(of: #"^/[A-Za-z0-9_-]{11}/?$"#, options: .regularExpression) != nil else { return nil }
            } else {
                guard ["www.youtube.com", "youtube.com", "m.youtube.com"].contains(host) else { return nil }
                if path == "/watch" {
                    let ids = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.filter { $0.name == "v" }
                    guard ids?.count == 1, let id = ids?.first?.value,
                          id.range(of: #"^[A-Za-z0-9_-]{11}$"#, options: .regularExpression) != nil else { return nil }
                } else {
                    guard path.range(of: #"^/(shorts|live)/[A-Za-z0-9_-]{11}/?$"#, options: .regularExpression) != nil else { return nil }
                }
            }
        }
        return url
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
        case "ERROR", "BLOCKED": .failed
        default: .unknown(.unrecognizedState)
        }
    }

    private static func parseDate(_ value: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return fractional.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }

    private static func safePlainText(_ value: String?, limit: Int) -> String {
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
    let needsDisplayName: Bool?
    let display: String?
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
    let n: HistoryCalendarAccountDTO
    let iv: Int?
    let ad: String?
    let cm: String?
    let canEditSchedule: Bool?
    let u: String?
    let thumbnailPath: String?
    let mediaPath: String?
    let mediaCount: Int?
    let g: String?
    let b: String?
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
    let isNativeSchedule: Bool
    let canEditSchedule: Bool?
    let postURL: URL?
    let previewURL: URL?
    let mediaCount: Int
    let hasVideo: Bool
    let batch: String?
}
struct TikTokCreatorInfoDTO: Decodable, Sendable {
    let nickname: String?
    let privacyLevelOptions: [String]
    let commentDisabled: Bool
    let duetDisabled: Bool?
    let stitchDisabled: Bool?
    let maximumVideoDurationSeconds: Int?
    let canPost: Bool

    enum CodingKeys: String, CodingKey {
        case nickname = "creator_nickname"
        case privacyLevelOptions = "privacy_level_options"
        case commentDisabled = "comment_disabled"
        case duetDisabled = "duet_disabled"
        case stitchDisabled = "stitch_disabled"
        case maximumVideoDurationSeconds = "max_video_post_duration_sec"
        case canPost = "can_post"
    }
}
