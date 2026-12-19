import Foundation

/// A small in-memory Inspiration server for UI tests. It answers the same routes as the real one.
@MainActor
final class FixtureInspirationTransport: InspirationTransport {
    enum Behavior { case library, empty, loading, failing }

    private let behavior: Behavior
    private var records: [[String: Any]]
    private var removed: [String: [String: Any]] = [:]
    private var created = 100

    init(_ behavior: Behavior) {
        self.behavior = behavior
        records = behavior == .library ? Self.samples : []
    }

    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        switch behavior {
        case .loading: try await Task.sleep(for: .seconds(3600))
        case .failing: throw URLError(.notConnectedToInternet)
        case .library, .empty: break
        }
        guard let url = request.url else { throw URLError(.badURL) }
        let route = url.path.split(separator: "/").map(String.init).drop { $0 != "inspirations" }.dropFirst()
        let body = request.httpBody.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any] ?? [:]
        switch (request.httpMethod ?? "GET", Array(route)) {
        case ("GET", []):
            return reply(list(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []), for: url)
        case ("POST", ["preview"]):
            let link = body["url"] as? String ?? ""
            let saved: Any = records.first { $0["url"] as? String == link } ?? NSNull()
            return reply(["url": link, "platform": Self.platform(of: link), "saved": saved], for: url)
        case ("POST", []):
            let link = body["url"] as? String ?? ""
            if let existing = records.first(where: { $0["url"] as? String == link }) {
                return reply(["inspiration": existing, "created": false], for: url)
            }
            created += 1
            let record: [String: Any] = ["id": "fixture-\(created)", "url": link, "platform": Self.platform(of: link),
                                         "note": body["note"] ?? NSNull(), "createdAt": Self.stamp(Date()),
                                         "channelIds": body["channelIds"] ?? []]
            records.insert(record, at: 0)
            return reply(["inspiration": record, "created": true], for: url, status: 201)
        case ("PUT", let path) where path.count == 1:
            guard let index = records.firstIndex(where: { $0["id"] as? String == path[0] }) else { return reply([:], for: url, status: 404) }
            if let note = body["note"] { records[index]["note"] = note }
            if let ids = body["channelIds"] { records[index]["channelIds"] = ids }
            if let used = body["used"] as? Bool { records[index]["usedAt"] = used ? Self.stamp(Date()) : NSNull() }
            return reply(records[index], for: url)
        case ("DELETE", let path) where path.count == 1:
            guard let index = records.firstIndex(where: { $0["id"] as? String == path[0] }) else { return reply([:], for: url, status: 404) }
            removed[path[0]] = records.remove(at: index)
            return reply(["id": path[0]], for: url)
        case ("POST", let path) where path.count == 2 && path[1] == "restore":
            guard let record = removed.removeValue(forKey: path[0]) else { return reply([:], for: url, status: 404) }
            records.append(record)
            records.sort { ($0["createdAt"] as? String ?? "") > ($1["createdAt"] as? String ?? "") }
            return reply(record, for: url)
        default:
            return reply([:], for: url, status: 404)
        }
    }

    private func list(_ query: [URLQueryItem]) -> [String: Any] {
        func value(_ name: String) -> String? { query.first { $0.name == name }?.value }
        let matches = records.filter { record in
            (value("platform").map { record["platform"] as? String == $0 } ?? true)
                && (value("channelId").map { (record["channelIds"] as? [String])?.contains($0) == true } ?? true)
                && (value("unused") != "true" || record["usedAt"] == nil || record["usedAt"] is NSNull)
        }
        return ["pages": 1, "results": matches]
    }

    private func reply(_ object: Any, for url: URL, status: Int = 200) -> (Data, HTTPURLResponse) {
        let data = (try? JSONSerialization.data(withJSONObject: object)) ?? Data()
        return (data, HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: nil)!)
    }

    private static func platform(of link: String) -> String {
        if link.contains("instagram.com") { return "instagram-standalone" }
        return link.contains("tiktok.com") ? "tiktok" : "youtube"
    }

    private static func stamp(_ date: Date) -> String { date.formatted(.iso8601) }

    private static var samples: [[String: Any]] {
        func record(_ id: String, _ link: String, _ platform: String, title: String?, author: String?, note: String?,
                    used: Bool, hoursAgo: Double, channels: [String]) -> [String: Any] {
            var value: [String: Any] = ["id": id, "url": link, "platform": platform,
                                        "createdAt": stamp(Date().addingTimeInterval(-hoursAgo * 3600)), "channelIds": channels]
            if let title { value["title"] = title }
            if let author { value["author"] = author }
            if let note { value["note"] = note }
            if used { value["usedAt"] = stamp(Date()) }
            return value
        }
        return [
            record("fixture-1", "https://www.instagram.com/reel/Post0Demo1/", "instagram-standalone",
                   title: "Three slow serves for a calmer toss", author: "Coach Maya", note: "Borrow the slow-motion opener",
                   used: false, hoursAgo: 1, channels: ["fixture-instagram"]),
            record("fixture-2", "https://www.tiktok.com/@maker/video/7301", "tiktok",
                   title: "Before and after: one week of serve practice", author: "@maker", note: nil,
                   used: true, hoursAgo: 5, channels: []),
            record("fixture-3", "https://youtu.be/Post0Demo3", "youtube", title: nil, author: nil, note: nil,
                   used: false, hoursAgo: 9, channels: []),
            record("fixture-4", "https://www.tiktok.com/@kitchen/video/7302", "tiktok", title: nil, author: "@kitchen",
                   note: "Cut on the beat", used: false, hoursAgo: 30, channels: ["fixture-tiktok"]),
            record("fixture-5", "https://www.instagram.com/reel/Post0Demo5/", "instagram-standalone",
                   title: "Footwork drill in a hallway", author: nil, note: nil, used: false, hoursAgo: 40, channels: []),
            record("fixture-6", "https://www.youtube.com/watch?v=Post0Demo6", "youtube",
                   title: "How I plan a week of videos in twenty minutes", author: "Planner Lab", note: nil,
                   used: false, hoursAgo: 60, channels: [])
        ]
    }
}
