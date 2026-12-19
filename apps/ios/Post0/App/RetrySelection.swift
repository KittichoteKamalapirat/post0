import Foundation

extension ComposerViewModel {
    func prepareRetry(only requested: Set<AccountID>) {
        guard !isPublishing, let state = publishState else { return }
        let targets = requested.intersection(state.retryableAccounts)
        guard !targets.isEmpty else { return }
        form.selectedAccountIDs = targets
        scheduledFor = nil
        prepareRetry()
    }
}
