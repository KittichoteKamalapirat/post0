import Foundation
import Observation

/// Everything the share extension decides for one shared link: whether Post0 can save it, who the person is,
/// what the server already knows about it, and what happens when they tap Save. A save the server cannot be
/// reached for is kept on the phone for the app to send. It lives in Shared so the unit tests can reach it.
@MainActor
@Observable
final class ShareModel {
    enum Stage: Equatable {
        case reading
        /// Nothing Post0 can save, with what to tell the person.
        case unsupported(String)
        case signedOut
        case editing
        case saving
        case saved(Outcome)
    }

    enum Outcome: Equatable {
        case saved
        case updated
        /// The server could not be reached; the app sends it later.
        case onThisPhone
    }

    enum Preview: Equatable {
        case loading
        case loaded(InspirationPreview)
        case unavailable
    }

    private(set) var stage = Stage.reading
    private(set) var link: URL?
    private(set) var preview = Preview.loading
    private(set) var channels: [ChannelSummary] = []
    private(set) var selectedChannelIDs: Set<String> = []
    private(set) var note = ""
    /// Why the last save did not go through. The person can try again.
    private(set) var failure: String?

    @ObservationIgnored private let sessions: (any SharedSessionStoring)?
    @ObservationIgnored private let snapshots: ChannelSnapshotStore?
    @ObservationIgnored private let outbox: InspirationOutbox?
    @ObservationIgnored private let executor: (any SessionHTTPExecutor)?
    @ObservationIgnored private var client: InspirationClient?
    @ObservationIgnored private var scope: String?
    @ObservationIgnored private var touchedNote = false
    @ObservationIgnored private var touchedChannels = false

    init(sessions: (any SharedSessionStoring)?, snapshots: ChannelSnapshotStore?, outbox: InspirationOutbox?,
         executor: (any SessionHTTPExecutor)? = nil) {
        self.sessions = sessions
        self.snapshots = snapshots
        self.outbox = outbox
        self.executor = executor
    }

    var provider: Provider? { link.flatMap(SharedLink.provider(of:)) }
    var alreadySaved: Inspiration? {
        if case .loaded(let preview) = preview { preview.saved } else { nil }
    }

    func start(with providers: [NSItemProvider]) async {
        guard stage == .reading else { return }
        guard let url = await SharedLink.load(from: providers) else {
            stage = .unsupported(InspirationWire.unsupportedLinkMessage)
            return
        }
        link = url
        guard let record = try? await sessions?.load(), let transport = try? SharedSessionTransport(record: record, executor: executor) else {
            stage = .signedOut
            return
        }
        client = InspirationClient(configuration: transport.configuration, transport: transport)
        scope = record.scope
        channels = record.scope.map { snapshots?.load(scope: $0) ?? [] } ?? []
        stage = .editing
        await loadPreview(of: url)
    }

    func setNote(_ text: String) {
        touchedNote = true
        note = String(text.prefix(InspirationWire.maximumNoteLength))
    }

    func setChannel(_ id: String, on isOn: Bool) {
        touchedChannels = true
        if isOn { selectedChannelIDs.insert(id) } else { selectedChannelIDs.remove(id) }
    }

    func save() async {
        guard stage == .editing, let link, let client else { return }
        failure = nil
        let change = pendingChange
        if alreadySaved != nil, change.note == nil, change.channelIDs == nil {
            stage = .saved(.updated)
            return
        }
        stage = .saving
        let unseen = alreadySaved == nil
        let outcome: Outcome = unseen ? .saved : .updated
        do {
            try await client.save(link, note: change.note, channelIDs: change.channelIDs, addingToSaved: unseen)
            stage = .saved(outcome)
        } catch InspirationError.unreachable {
            keepOnThisPhone(link, change, addsToSaved: unseen)
        } catch InspirationError.signedOut {
            stage = .signedOut
        } catch InspirationError.rejected(let message) {
            stage = .unsupported(message)
        } catch {
            fail()
        }
    }

    /// Only what the person changed from what the server has, so a save never overwrites a note or channels
    /// chosen somewhere else. Channels this phone does not know about are left out of both sides.
    private var pendingChange: InspirationChange {
        let saved = alreadySaved
        let trimmed = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let known = Set(channels.map(\.id))
        let chosen = channels.map(\.id).filter(selectedChannelIDs.contains)
        return InspirationChange(
            note: trimmed == (saved?.note ?? "") ? nil : trimmed,
            channelIDs: Set(chosen) == Set(saved?.channelIDs ?? []).intersection(known) ? nil : chosen
        )
    }

    private func keepOnThisPhone(_ link: URL, _ change: InspirationChange, addsToSaved: Bool) {
        guard let outbox, let scope else { return fail() }
        do {
            try outbox.add(OutboxItem(scope: scope, url: link, note: change.note, channelIDs: change.channelIDs,
                                      addsToSaved: addsToSaved))
            stage = .saved(.onThisPhone)
        } catch {
            fail()
        }
    }

    private func fail() {
        failure = "Couldn’t save this video. Check your connection and try again."
        stage = .editing
    }

    private func loadPreview(of url: URL) async {
        guard let client else { return }
        do {
            let result = try await client.preview(url)
            // While a save is on its way too: if it fails, the sheet opens again with the preview in it.
            guard stage == .editing || stage == .saving else { return }
            preview = .loaded(result)
            if let saved = result.saved {
                if !touchedNote { note = saved.note ?? "" }
                if !touchedChannels { selectedChannelIDs = Set(saved.channelIDs) }
            }
        } catch InspirationError.signedOut {
            if stage == .editing { stage = .signedOut }
        } catch InspirationError.rejected(let message) {
            if stage == .editing { stage = .unsupported(message) }
        } catch {
            preview = .unavailable
        }
    }
}
