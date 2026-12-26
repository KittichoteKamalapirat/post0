import Foundation
import StoreKit

/// Decides when Post0 may ask for an App Store rating. Modeled on Piiman's policy.
/// Asks after the 1st and 3rd post that reaches every chosen channel, at most once per
/// app version and never twice within 90 days.
struct AppReviewRequestPolicy {
    static let askAfterPosts: Set<Int> = [1, 3]

    private enum Key {
        static let successfulPosts = "post0.review.successfulPosts"
        static let lastAttemptDate = "post0.review.lastAttemptDate"
        static let lastAttemptVersion = "post0.review.lastAttemptVersion"
    }

    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    /// Counts one successful post and says whether this is a moment to ask.
    @discardableResult
    func recordSuccessfulPost() -> Bool {
        let count = defaults.integer(forKey: Key.successfulPosts) + 1
        defaults.set(count, forKey: Key.successfulPosts)
        return Self.askAfterPosts.contains(count)
    }

    func recordAttempt(now: Date, appVersion: String) -> Bool {
        guard !appVersion.isEmpty, defaults.string(forKey: Key.lastAttemptVersion) != appVersion else {
            return false
        }
        if let lastAttempt = defaults.object(forKey: Key.lastAttemptDate) as? Date,
           now.timeIntervalSince(lastAttempt) < 90 * 24 * 60 * 60 {
            return false
        }
        defaults.set(now, forKey: Key.lastAttemptDate)
        defaults.set(appVersion, forKey: Key.lastAttemptVersion)
        return true
    }
}

enum AppReviewRequest {
    /// True when the system review prompt may be shown now. Debug, TestFlight and
    /// sandbox installs never count, so only App Store users use up the yearly limit.
    @MainActor
    static func shouldRequest(policy: AppReviewRequestPolicy = AppReviewRequestPolicy()) async -> Bool {
        #if DEBUG
        return false
        #else
        guard let appVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String,
              let result = try? await AppTransaction.shared,
              case .verified(let transaction) = result,
              transaction.environment == .production
        else { return false }
        return policy.recordAttempt(now: .now, appVersion: appVersion)
        #endif
    }
}
