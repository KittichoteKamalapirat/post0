import Foundation

extension PublicationRow {
    var canManageSchedule: Bool {
        guard case .pending = status, case .supported = channel.platform else { return false }
        return (canEditSchedule ?? isNativeSchedule) && !isRecurring && publishTime > Date()
    }
}

struct ScheduledPost: Decodable {
    let id: String
    let integrationId: String
    let content: String
    let publishTime: Int64
    let version: String

    var date: Date { Date(timeIntervalSince1970: Double(publishTime) / 1_000) }

    enum Change {
        case save(caption: String, date: Date)
        case cancel
    }

    func changeRequest(_ change: Change, now: Date = Date()) throws -> Data {
        var payload = ["version": version] as [String: Any]
        switch change {
        case .save(let caption, let date):
            guard self.date.timeIntervalSince(now) > 60 else { throw ScheduleError.tooLate }
            guard !caption.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  date.timeIntervalSince(now) > 60 else { throw ScheduleError.invalid }
            payload["action"] = "save"
            payload["content"] = caption
            payload["publishTime"] = Int64((date.timeIntervalSince1970 * 1_000).rounded())
        case .cancel:
            payload["action"] = "cancel"
        }
        return try JSONSerialization.data(withJSONObject: payload)
    }
}

enum ScheduleError: LocalizedError {
    case invalid, stale, proRequired, unavailable, tooLate, permission

    var errorDescription: String? {
        switch self {
        case .permission: "You don’t have permission to change this post in the current workspace."
        case .tooLate: "Edits close one minute before publishing. You can still delete this post."
        case .invalid: "Check the caption and choose a time more than a minute from now."
        case .stale: "This post changed or is no longer scheduled. Close this sheet and refresh your posts."
        case .proRequired: "That month is full. Choose another month or upgrade to Post0 Pro."
        case .unavailable: "We couldn't confirm the schedule. Refresh your posts before trying again."
        }
    }
}

@MainActor
struct ScheduleClient {
    let configuration: SessionConfiguration
    let transport: any PublishingTransport

    func load(_ row: PublicationRow) async throws -> ScheduledPost {
        let data = try await request(row)
        let post = try JSONDecoder().decode(ScheduledPost.self, from: data)
        guard post.id == row.id.rawValue, post.integrationId == row.channel.id.rawValue,
              !post.version.isEmpty, post.date > Date() else { throw ScheduleError.stale }
        return post
    }

    func apply(_ change: ScheduledPost.Change, to post: ScheduledPost, row: PublicationRow) async throws {
        guard post.id == row.id.rawValue, post.integrationId == row.channel.id.rawValue else {
            throw ScheduleError.stale
        }
        let data = try await request(row, body: post.changeRequest(change))
        let receipt = try JSONDecoder().decode([String: String].self, from: data)
        let expected = switch change { case .save: "save"; case .cancel: "cancel" }
        guard receipt["id"] == post.id, receipt["action"] == expected else { throw ScheduleError.unavailable }
    }

    private func request(_ row: PublicationRow, body: Data? = nil) async throws -> Data {
        guard row.canManageSchedule,
              row.id.rawValue.range(of: #"^[a-zA-Z0-9_-]{1,256}$"#, options: .regularExpression) != nil
        else { throw ScheduleError.stale }
        var request = URLRequest(url: configuration.apiURL(path: "posts/\(row.id.rawValue)/scheduled"))
        request.cachePolicy = .reloadIgnoringLocalCacheData
        if let body {
            request.httpMethod = "PUT"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }
        let (data, response) = try await transport.send(request)
        switch response.statusCode {
        case 200: return data
        case 400: throw ScheduleError.invalid
        case 402: throw ScheduleError.proRequired
        case 403: throw ScheduleError.permission
        case 404, 409: throw ScheduleError.stale
        default: throw ScheduleError.unavailable
        }
    }
}
