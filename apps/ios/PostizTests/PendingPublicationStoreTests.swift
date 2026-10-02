import XCTest
@testable import Postiz

@MainActor
final class PendingPublicationStoreTests: XCTestCase {
    func testRoundTripBoundsAndClearsSafePublicationRecords() {
        let suite = "PendingPublicationStoreTests-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = PendingPublicationStore(defaults: defaults)
        let values = (0..<25).map {
            PendingPublication(
                accountID: "account-\($0)",
                postID: "post-\($0)",
                provider: "youtube",
                accountName: "Channel \($0)",
                submittedAt: Date(timeIntervalSince1970: Double($0))
            )
        }

        store.replace(values)

        XCTAssertEqual(store.load(), Array(values.suffix(20)))
        store.clear()
        XCTAssertTrue(store.load().isEmpty)
    }

    func testRecordsForTheSameAccountAreKeyedAndRemovedByPostID() {
        let suite = "PendingPublicationStoreTests-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = PendingPublicationStore(defaults: defaults)
        let first = PendingPublication(accountID: "account", postID: "post-1", provider: "youtube",
                                       accountName: "Channel", submittedAt: .distantPast)
        let second = PendingPublication(accountID: "account", postID: "post-2", provider: "youtube",
                                        accountName: "Channel", submittedAt: .now)

        store.save(first)
        store.save(second)
        store.remove(postID: first.postID)

        XCTAssertEqual(store.load(), [second])
    }

    func testRetainOwnerScopePreventsCrossSessionDisclosure() {
        let suite = "PendingPublicationStoreTests-\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let store = PendingPublicationStore(defaults: defaults)
        let prior = PendingPublication(ownerScope: "user-a|org-a", accountID: "account-a", postID: "post-a",
                                       provider: "youtube", accountName: "Prior channel", submittedAt: .distantPast)
        let current = PendingPublication(ownerScope: "user-b|org-b", accountID: "account-b", postID: "post-b",
                                         provider: "youtube", accountName: "Current channel", submittedAt: .now)
        store.replace([prior, current])

        store.retain(ownerScope: "user-b|org-b")

        XCTAssertEqual(store.load(), [current])
    }
}
