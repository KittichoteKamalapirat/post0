import Foundation

@MainActor
protocol InspirationTransport {
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
}

@MainActor
struct InspirationClient {
    let configuration: SessionConfiguration
    let transport: any InspirationTransport

    func list(page: Int, filter: InspirationFilter) async throws -> InspirationPage {
        var query = [URLQueryItem(name: "page", value: String(page))]
        if let provider = filter.provider { query.append(URLQueryItem(name: "platform", value: provider.integrationIdentifier)) }
        if let channelID = filter.channelID { query.append(URLQueryItem(name: "channelId", value: channelID)) }
        if filter.unusedOnly { query.append(URLQueryItem(name: "unused", value: "true")) }
        return try await perform(.get, "inspirations", query: query)
    }

    func preview(_ url: URL) async throws -> InspirationPreview {
        try await perform(.post, "inspirations/preview", body: ["url": url.absoluteString])
    }

    /// Saves a link, then applies the note and channels the person chose. The server returns the first
    /// save unchanged when the link is already there, so repeating this call is safe.
    @discardableResult
    func save(_ url: URL, note: String? = nil, channelIDs: [String]? = nil) async throws -> Inspiration {
        struct Body: Encodable { let url: String; let note: String?; let channelIds: [String]? }
        struct Saved: Decodable { let inspiration: Inspiration; let created: Bool }
        let saved: Saved = try await perform(.post, "inspirations",
                                             body: Body(url: url.absoluteString, note: note, channelIds: channelIDs))
        guard !saved.created, note != nil || channelIDs != nil else { return saved.inspiration }
        return try await update(saved.inspiration.id, InspirationChange(note: note, channelIDs: channelIDs))
    }

    func update(_ id: String, _ change: InspirationChange) async throws -> Inspiration {
        struct Body: Encodable { let note: String?; let channelIds: [String]?; let used: Bool? }
        return try await perform(.put, "inspirations/\(id)",
                                 body: Body(note: change.note, channelIds: change.channelIDs, used: change.used))
    }

    func remove(_ id: String) async throws {
        struct Removed: Decodable { let id: String }
        _ = try await perform(.delete, "inspirations/\(id)") as Removed
    }

    func restore(_ id: String) async throws -> Inspiration {
        try await perform(.post, "inspirations/\(id)/restore")
    }

    private enum Method: String { case get = "GET", post = "POST", put = "PUT", delete = "DELETE" }

    private func perform<Result: Decodable>(_ method: Method, _ path: String, query: [URLQueryItem] = [],
                                            body: (any Encodable)? = nil) async throws -> Result {
        var components = URLComponents(url: configuration.apiURL(path: path), resolvingAgainstBaseURL: false)
        if !query.isEmpty { components?.queryItems = query }
        guard let url = components?.url else { throw SessionError.invalidConfiguration }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
        request.httpMethod = method.rawValue
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        let data: Data
        let response: HTTPURLResponse
        do {
            (data, response) = try await transport.send(request)
        } catch SessionError.authenticationRequired {
            throw InspirationError.signedOut
        } catch SessionError.staleSession {
            throw InspirationError.signedOut
        } catch is URLError {
            throw InspirationError.unreachable
        }
        switch response.statusCode {
        case 200...299: break
        case 401, 403: throw InspirationError.signedOut
        case 404: throw InspirationError.notFound
        case 400, 422: throw InspirationError.rejected(Self.message(in: data))
        default: throw InspirationError.unreachable
        }
        do {
            return try InspirationWire.decoder.decode(Result.self, from: data)
        } catch {
            throw InspirationError.unreachable
        }
    }

    private static func message(in data: Data) -> String {
        struct Failure: Decodable {
            let message: [String]
            init(from decoder: Decoder) throws {
                let values = try decoder.container(keyedBy: Key.self)
                if let text = try? values.decode(String.self, forKey: .message) { message = [text] }
                else { message = try values.decode([String].self, forKey: .message) }
            }
            enum Key: String, CodingKey { case message }
        }
        return (try? JSONDecoder().decode(Failure.self, from: data))?.message.first ?? "Post0 could not save this link."
    }
}
