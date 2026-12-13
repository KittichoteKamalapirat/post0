import Foundation

enum UploadState: Equatable, Sendable {
    case pending
    case uploading(progress: Double)
    case uploaded
    case failed
    case cancelled
}

enum DestinationState: Equatable, Sendable {
    case pending
    case submitting
    case accepted(PostID)
    case processing(PostID)
    case published(PostID)
    case failed(postID: PostID?, reason: String, recovery: FailureRecovery)
    case outcomeUnknown(postID: PostID?)
    case cancelled
}

enum FailureRecovery: Equatable, Sendable {
    case signIn
    case reconnect
    case editDraft
    case retrySafe
    case inspectStatus
}

struct PublishState: Equatable, Sendable {
    private(set) var upload: UploadState = .pending
    private(set) var destinations: [AccountID: DestinationState]

    init(draft: DraftPost) {
        destinations = Dictionary(uniqueKeysWithValues: draft.destinations.map { ($0.account.id, .pending) })
    }

    mutating func apply(_ event: PublishEvent) throws {
        switch event {
        case .uploadStarted:
            guard upload == .pending else { throw DomainError.invalidTransition }
            upload = .uploading(progress: 0)
        case .uploadProgress(let progress):
            guard case .uploading = upload, progress.isFinite, (0...1).contains(progress) else {
                throw DomainError.invalidTransition
            }
            upload = .uploading(progress: progress)
        case .uploadCompleted:
            guard case .uploading = upload else { throw DomainError.invalidTransition }
            upload = .uploaded
        case .uploadFailed:
            guard case .uploading = upload else { throw DomainError.invalidTransition }
            upload = .failed
        case .uploadCancelled:
            switch upload {
            case .pending, .uploading: break
            default: throw DomainError.invalidTransition
            }
            upload = .cancelled
        case .submissionStarted(let account):
            try transition(account, from: [.pending], to: .submitting, uploadRequired: true)
        case .accepted(let account, let post):
            try transition(account, from: [.submitting], to: .accepted(post))
        case .processing(let account):
            guard let post = postID(for: account, allowed: [.accepted, .processing]) else {
                throw DomainError.invalidTransition
            }
            destinations[account] = .processing(post)
        case .published(let account):
            guard let post = postID(for: account, allowed: [.accepted, .processing]) else {
                throw DomainError.invalidTransition
            }
            destinations[account] = .published(post)
        case .failed(let account, let reason, let recovery):
            guard let current = destinations[account], current.isActive else {
                throw DomainError.invalidTransition
            }
            destinations[account] = .failed(
                postID: current.postID,
                reason: reason,
                recovery: recovery
            )
        case .outcomeUnknown(let account, let postID):
            try transition(account, from: [.submitting], to: .outcomeUnknown(postID: postID))
        case .cancelled(let account):
            try transition(account, from: [.pending, .submitting], to: .cancelled)
        }
    }

    func tracks(_ postID: PostID, for account: AccountID) -> Bool {
        destinations[account]?.postID == postID
    }

    private mutating func transition(
        _ account: AccountID,
        from allowed: [DestinationState.Kind],
        to next: DestinationState,
        uploadRequired: Bool = false
    ) throws {
        guard let current = destinations[account], allowed.contains(current.kind),
              !uploadRequired || upload == .uploaded else {
            throw DomainError.invalidTransition
        }
        destinations[account] = next
    }

    private func postID(for account: AccountID, allowed: [DestinationState.Kind]) -> PostID? {
        guard let current = destinations[account], allowed.contains(current.kind) else { return nil }
        switch current {
        case .accepted(let id), .processing(let id): return id
        default: return nil
        }
    }
}

enum PublishEvent: Sendable {
    case uploadStarted
    case uploadProgress(Double)
    case uploadCompleted
    case uploadFailed
    case uploadCancelled
    case submissionStarted(AccountID)
    case accepted(AccountID, PostID)
    case processing(AccountID)
    case published(AccountID)
    case failed(AccountID, String, FailureRecovery)
    case outcomeUnknown(AccountID, PostID?)
    case cancelled(AccountID)
}

private extension DestinationState {
    enum Kind {
        case pending, submitting, accepted, processing, published, failed, outcomeUnknown, cancelled
    }

    var kind: Kind {
        switch self {
        case .pending: .pending
        case .submitting: .submitting
        case .accepted: .accepted
        case .processing: .processing
        case .published: .published
        case .failed: .failed
        case .outcomeUnknown: .outcomeUnknown
        case .cancelled: .cancelled
        }
    }

    var isActive: Bool {
        switch self {
        case .submitting, .accepted, .processing: true
        default: false
        }
    }

    var postID: PostID? {
        switch self {
        case .accepted(let id), .processing(let id), .published(let id): id
        case .failed(let id, _, _), .outcomeUnknown(let id): id
        default: nil
        }
    }
}

extension PublishState {
    var retryableAccounts: Set<AccountID> {
        Set(destinations.compactMap { id, state in
            guard case .failed(_, _, let recovery) = state,
                  recovery == .editDraft || recovery == .retrySafe else { return nil }
            return id
        })
    }
}
