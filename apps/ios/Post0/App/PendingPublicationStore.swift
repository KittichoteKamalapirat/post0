import Foundation

struct PendingPublication: Codable, Equatable {
    let ownerScope: String?
    let accountID: String
    let postID: String
    let provider: String
    let accountName: String
    let submittedAt: Date

    init(ownerScope: String? = nil, accountID: String, postID: String, provider: String,
         accountName: String, submittedAt: Date) {
        self.ownerScope = ownerScope
        self.accountID = accountID
        self.postID = postID
        self.provider = provider
        self.accountName = accountName
        self.submittedAt = submittedAt
    }
}

@MainActor
final class PendingPublicationStore {
    private let defaults: UserDefaults
    private let key = "postiz.pending-publications.v1"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    func load() -> [PendingPublication] {
        guard let data = defaults.data(forKey: key),
              let values = try? JSONDecoder().decode([PendingPublication].self, from: data) else {
            return []
        }
        return values
    }

    func replace(_ values: [PendingPublication]) {
        let bounded = Array(values.suffix(20))
        if bounded.isEmpty {
            defaults.removeObject(forKey: key)
        } else if let data = try? JSONEncoder().encode(bounded) {
            defaults.set(data, forKey: key)
        }
    }

    func save(_ publication: PendingPublication) {
        var values = load()
        values.removeAll { $0.postID == publication.postID }
        values.append(publication)
        replace(values)
    }

    func remove(postID: String) {
        replace(load().filter { $0.postID != postID })
    }

    func retain(ownerScope: String) {
        replace(load().filter { $0.ownerScope == ownerScope })
    }

    func clear() {
        defaults.removeObject(forKey: key)
    }
}
