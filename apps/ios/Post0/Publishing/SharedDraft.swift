import CryptoKit
import Foundation

struct DraftReference: Codable, Equatable, Sendable {
    let id: String
    let version: String
}

enum DraftSyncStatus: String, Codable, Sendable {
    case synced, pending, needsChannel, conflict, webOnly, device, failed
}

enum DraftSyncError: LocalizedError {
    case stale, unsupported, invalid, offline

    var errorDescription: String? {
        switch self {
        case .stale: "This draft changed on another device. Refresh Drafts to see the latest version."
        case .unsupported: "Open this draft on the web to keep its channel settings."
        case .invalid: "Post0 couldn’t sync the draft. Check the selected accounts and media."
        case .offline: "Connect to the internet and try again."
        }
    }
}

struct SharedDraft: Decodable, Sendable {
    struct List: Decodable { let drafts: [SharedDraft] }
    struct Attachment: Codable, Sendable {
        let id: String
        let path: String
        var thumbnail: String?
        var requiresWeb = false

        private enum CodingKeys: String, CodingKey { case id, path, thumbnail }
    }
    struct Channel: Codable, Sendable {
        let integrationId: String
        let provider: String
        let settings: Settings
        var requiresWeb = false

        private enum CodingKeys: String, CodingKey { case integrationId, provider, settings }
    }
    struct Settings: Codable, Sendable, Equatable {
        var post_type: String?
        var who_can_reply_post: String?
        var post_as_images_carousel: Bool?
        var board: String?
        var link: String?
        var title: String?
        var type: String?
        var selfDeclaredMadeForKids: String?
        var content_posting_method: String?
        var privacy_level: String?
        var comment: Bool?
        var duet: Bool?
        var stitch: Bool?
        var brand_content_toggle: Bool?
        var brand_organic_toggle: Bool?
        var disclose: Bool?
        var video_made_with_ai: Bool?
        var autoAddMusic: String?
    }
    struct Write: Encodable {
        let id: String
        let version: String?
        let text: String
        let media: [Attachment]
        let destinations: [Channel]

        init(id: UUID, base: DraftReference?, form: ComposerFormState, files: [UploadedFile],
             accounts: [ConnectedAccount]) throws {
            self.id = base?.id ?? id.uuidString
            version = base?.version
            text = form.text
            media = files.map { Attachment(id: $0.id, path: $0.path) }
            let selected = accounts.filter(form.isSelected)
            guard !selected.isEmpty, selected.count == form.selectedAccountIDs.count,
                  selected.count <= 10 else { throw DraftSyncError.invalid }
            destinations = selected.map { account in
                let settings: Settings
                switch account.provider {
                case .instagram, .facebook:
                    settings = Settings(post_type: "post")
                case .threads:
                    settings = Settings()
                case .pinterest:
                    settings = Settings(board: form.pinterestBoards?[account.id.rawValue], link: form.pinLink, title: form.pinTitle)
                case .linkedin:
                    settings = Settings(post_as_images_carousel: false)
                case .x:
                    settings = Settings(who_can_reply_post: "everyone")
                case .youtube:
                    settings = Settings(title: form.resolvedCustomTitle ?? (try? PostText(form.text).youtubeTitle()),
                                        type: form.youtubeVisibility.rawValue,
                                        selfDeclaredMadeForKids: form.youtubeMadeForKids ? "yes" : "no")
                case .tiktok:
                    settings = Settings(content_posting_method: form.tiktokInbox == true ? "UPLOAD" : "DIRECT_POST", privacy_level: form.tiktokPrivacy?.rawValue,
                                        comment: form.tiktokAllowComments, duet: form.tiktokAllowDuet,
                                        stitch: form.tiktokAllowStitch, brand_content_toggle: form.tiktokBrandedContent,
                                        brand_organic_toggle: form.tiktokYourBrand, disclose: form.tiktokDiscloseCommercialContent,
                                        video_made_with_ai: form.tiktokAIGenerated, autoAddMusic: form.tiktokAutoMusic == true ? "yes" : "no")
                }
                return Channel(integrationId: account.id.rawValue, provider: account.provider.integrationIdentifier,
                               settings: settings)
            }
        }
    }

    let id: String
    let version: String
    let updatedAt: String
    let text: String
    let media: [Attachment]
    let destinations: [Channel]
    let editable: Bool
    var reference: DraftReference { DraftReference(id: id, version: version) }

    // Web group identifiers aren't necessarily UUIDs. Only the local view uses this digest.
    var localID: UUID {
        let digest = SHA256.hash(data: Data(id.utf8))
        return digest.withUnsafeBytes { UUID(uuid: $0.loadUnaligned(as: uuid_t.self)) }
    }

    func summary(configuration: SessionConfiguration) -> LocalDraft {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let date = formatter.date(from: updatedAt) ?? ISO8601DateFormatter().date(from: updatedAt) ?? .distantPast
        let video = media.first.map { URL(string: $0.path)?.pathExtension.lowercased() == "mp4" } ?? false
        let preview = PublishingWire.safeProfileImageURL(media.first?.thumbnail, configuration: configuration)
            ?? PublishingWire.safeProfileImageURL(media.first?.path, configuration: configuration)
        let form = try? form()
        return LocalDraft(id: localID, text: text, updatedAt: date, photoCount: video ? 0 : media.count,
                          hasVideo: video, selectedAccountIDs: form?.selectedAccountIDs ?? [],
                          previewURL: preview, syncStatus: form == nil ? .webOnly : .synced, base: reference)
    }

    func form() throws -> ComposerFormState {
        guard editable, !destinations.isEmpty, !media.contains(where: \.requiresWeb),
              !destinations.contains(where: \.requiresWeb) else { throw DraftSyncError.unsupported }
        var form = ComposerFormState(text: text)
        var platforms: [Provider: Settings] = [:]
        for destination in destinations {
            guard let provider = Provider(integrationIdentifier: destination.provider),
                  provider == .pinterest || platforms[provider] == nil || platforms[provider] == destination.settings else { throw DraftSyncError.unsupported }
            if provider == .pinterest, let prior = platforms[provider],
               prior.title != destination.settings.title || prior.link != destination.settings.link {
                throw DraftSyncError.unsupported
            }
            platforms[provider] = destination.settings
            form.selectedAccountIDs.insert(try AccountID(destination.integrationId))
            let settings = destination.settings
            switch provider {
            case .pinterest:
                if form.pinterestBoards == nil { form.pinterestBoards = [:] }
                form.pinterestBoards?[destination.integrationId] = settings.board
                form.pinTitle = settings.title
                form.pinLink = settings.link
            case .threads:
                break
            case .linkedin:
                guard settings.post_as_images_carousel != true else { throw DraftSyncError.unsupported }
            case .x:
                guard settings.who_can_reply_post ?? "everyone" == "everyone" else { throw DraftSyncError.unsupported }
            case .instagram, .facebook:
                guard settings.post_type ?? "post" == "post" else { throw DraftSyncError.unsupported }
            case .youtube:
                guard ["yes", "no"].contains(settings.selfDeclaredMadeForKids ?? "no"),
                      let visibility = YouTubeVisibility(rawValue: settings.type ?? "private") else {
                    throw DraftSyncError.unsupported
                }
                form.youtubeVisibility = visibility
                if settings.title != (try? PostText(text).youtubeTitle()) { form.customYouTubeTitle = settings.title }
                form.youtubeMadeForKids = settings.selfDeclaredMadeForKids == "yes"
            case .tiktok:
                guard ["DIRECT_POST", "UPLOAD"].contains(settings.content_posting_method ?? "DIRECT_POST"),
                      ["yes", "no"].contains(settings.autoAddMusic ?? "no") else {
                    throw DraftSyncError.unsupported
                }
                form.tiktokPrivacy = settings.privacy_level.flatMap(TikTokPrivacy.init(rawValue:))
                if settings.content_posting_method == "UPLOAD" { form.tiktokInbox = true }
                if settings.autoAddMusic == "yes" { form.tiktokAutoMusic = true }
                form.tiktokAllowComments = settings.comment ?? false
                form.tiktokAllowDuet = settings.duet ?? false
                form.tiktokAllowStitch = settings.stitch ?? false
                form.tiktokYourBrand = settings.brand_organic_toggle ?? false
                form.tiktokBrandedContent = settings.brand_content_toggle ?? false
                form.tiktokDiscloseCommercialContent = settings.disclose ?? (form.tiktokYourBrand || form.tiktokBrandedContent)
                form.tiktokAIGenerated = settings.video_made_with_ai ?? false
            }
        }
        return form
    }
}

// Unknown provider or attachment fields must survive a round trip, even on a newer server.
private struct DraftField: CodingKey {
    let stringValue: String
    var intValue: Int? { nil }
    init?(intValue: Int) { return nil }
    init?(stringValue: String) { self.stringValue = stringValue }
}

extension SharedDraft.Attachment {
    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: CodingKeys.self)
        id = try fields.decode(String.self, forKey: .id)
        path = try fields.decode(String.self, forKey: .path)
        thumbnail = try fields.decodeIfPresent(String.self, forKey: .thumbnail)
        requiresWeb = try decoder.container(keyedBy: DraftField.self).allKeys.contains {
            CodingKeys(stringValue: $0.stringValue) == nil
        }
    }
}

extension SharedDraft.Channel {
    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: CodingKeys.self)
        integrationId = try fields.decode(String.self, forKey: .integrationId)
        provider = try fields.decode(String.self, forKey: .provider)
        guard let options = try? fields.decode(SharedDraft.Settings.self, forKey: .settings) else {
            settings = SharedDraft.Settings()
            requiresWeb = true
            return
        }
        settings = options
        let raw = try fields.nestedContainer(keyedBy: DraftField.self, forKey: .settings)
        let allowed: Set<String> = switch Provider(integrationIdentifier: provider) {
        case .instagram, .facebook: ["post_type"]
        case .x: ["who_can_reply_post"]
        case .pinterest: ["board", "title", "link"]
        case .linkedin: ["post_as_images_carousel"]
        case .youtube: ["title", "type", "selfDeclaredMadeForKids"]
        case .tiktok: ["content_posting_method", "privacy_level", "comment", "duet", "stitch",
                       "brand_content_toggle", "brand_organic_toggle", "disclose", "video_made_with_ai", "autoAddMusic"]
        case .threads, nil: []
        }
        requiresWeb = raw.allKeys.contains { !allowed.contains($0.stringValue) }
    }
}

@MainActor
struct DraftClient {
    let configuration: SessionConfiguration
    let transport: any PublishingTransport

    func list() async throws -> [SharedDraft] {
        let data = try await request(URLRequest(url: configuration.apiURL(path: "posts/drafts"), cachePolicy: .reloadIgnoringLocalCacheData))
        let drafts = try JSONDecoder().decode(SharedDraft.List.self, from: data).drafts
        guard Set(drafts.map(\.id)).count == drafts.count else { throw DraftSyncError.invalid }
        return drafts
    }

    func save(_ payload: SharedDraft.Write) async throws -> SharedDraft {
        var request = URLRequest(url: configuration.apiURL(path: "posts/drafts"))
        request.httpMethod = "PUT"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(payload)
        let data = try await self.request(request)
        let saved = try JSONDecoder().decode(SharedDraft.self, from: data)
        guard saved.id == payload.id, !saved.version.isEmpty else { throw DraftSyncError.invalid }
        return saved
    }

    func delete(_ source: DraftReference) async throws {
        guard source.id.range(of: #"^[a-zA-Z0-9_-]{1,256}$"#, options: .regularExpression) != nil else {
            throw DraftSyncError.invalid
        }
        let url = configuration.apiURL(path: "posts/drafts/\(source.id)")
            .appending(queryItems: [URLQueryItem(name: "version", value: source.version)])
        var request = URLRequest(url: url)
        request.httpMethod = "DELETE"
        let data = try await self.request(request)
        guard try JSONDecoder().decode([String: String].self, from: data)["id"] == source.id else {
            throw DraftSyncError.invalid
        }
    }

    private func request(_ input: URLRequest) async throws -> Data {
        var request = input
        request.cachePolicy = .reloadIgnoringLocalCacheData
        let (data, response) = try await transport.send(request)
        switch response.statusCode {
        case 200, 201: return data
        case 404, 409: throw DraftSyncError.stale
        case 400, 403, 422: throw DraftSyncError.invalid
        default: throw DraftSyncError.offline
        }
    }

    func open(_ draft: SharedDraft, videos: VideoStore) async throws -> RestoredDraft {
        let form = try draft.form()
        guard !draft.media.isEmpty else { return RestoredDraft(form: form, video: nil) }
        guard draft.media.count <= LocalMedia.maxPhotos else { throw DraftSyncError.unsupported }
        let directory = URL.temporaryDirectory.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        // Fetch public media separately so Post0 credentials never go to a CDN.
        let session = URLSession(configuration: .ephemeral)
        defer { session.invalidateAndCancel() }
        var urls: [URL] = []
        for item in draft.media {
            guard let url = PublishingWire.safeProfileImageURL(item.path, configuration: configuration),
                  ["jpg", "jpeg", "png", "webp", "mp4"].contains(url.pathExtension.lowercased()) else {
                throw DraftSyncError.unsupported
            }
            let (file, response) = try await session.download(from: url)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { throw DraftSyncError.offline }
            let target = directory.appending(path: String(urls.count)).appendingPathExtension(url.pathExtension.lowercased())
            try FileManager.default.moveItem(at: file, to: target)
            urls.append(target)
        }
        let media: LocalMedia
        if urls.count == 1 && urls[0].pathExtension == "mp4" {
            media = try await videos.importFile(at: urls[0])
        } else {
            media = try await videos.importPhotos(at: urls)
        }
        return RestoredDraft(form: form, video: media)
    }
}
