import Foundation
import Observation

extension Post0Session: InspirationTransport {}

/// The saved videos behind the Inspiration tab: paging, filters, and edits that show at once and are
/// undone if the server refuses them.
@MainActor
@Observable
final class InspirationLibrary {
    enum Phase: Equatable { case loading, loaded, failed }

    struct Banner: Equatable, Identifiable {
        let id = UUID()
        let message: String
        var undo: Inspiration?
    }

    private(set) var items: [Inspiration] = []
    private(set) var phase = Phase.loading
    private(set) var isLoadingMore = false
    private(set) var loadMoreFailed = false
    private(set) var banner: Banner?
    /// Notes typed but not yet accepted by the server, by video. They stay until a save succeeds.
    private(set) var unsyncedNotes: [String: String] = [:]
    private(set) var filter = InspirationFilter()

    @ObservationIgnored private let client: InspirationClient
    @ObservationIgnored private let outbox: InspirationOutbox?
    @ObservationIgnored private let snapshots: ChannelSnapshotStore?
    @ObservationIgnored private var page = 0
    @ObservationIgnored private var pageCount = 0
    /// Videos left the list since the last page was loaded, so the next ones moved up into that page.
    @ObservationIgnored private var lastPageMoved = false
    @ObservationIgnored private var generation = 0
    /// Changes with the member or workspace. What was started for the old one must not touch the new one.
    @ObservationIgnored private var owner = 0
    /// The last edit of each video that is still being sent. The next edit of that video waits for it.
    @ObservationIgnored private var sends: [String: Task<Bool, Never>] = [:]
    /// What the server last said about each video with an edit still being sent.
    @ObservationIgnored private var confirmed: [String: Inspiration] = [:]
    @ObservationIgnored private var loadedAt: Date?
    @ObservationIgnored private var noteFlushes: [String: Task<Void, Never>] = [:]
    @ObservationIgnored private var bannerTimer: Task<Void, Never>?

    /// `outbox` and `snapshots` are the files shared with the share extension; without them there is none.
    init(client: InspirationClient, outbox: InspirationOutbox? = nil, snapshots: ChannelSnapshotStore? = nil) {
        self.client = client
        self.outbox = outbox
        self.snapshots = snapshots
    }

    var canLoadMore: Bool { page < pageCount }

    /// Forgets everything, for a different member or workspace.
    func reset() {
        snapshots?.clear()
        owner += 1
        sends = [:]
        confirmed = [:]
        filter = InspirationFilter()
        restart()
        banner = nil
        unsyncedNotes = [:]
        loadedAt = nil
        noteFlushes.values.forEach { $0.cancel() }
        noteFlushes = [:]
    }

    /// Gives the share extension this workspace's channels to offer, then sends the saves it kept while
    /// offline. Call it only once the channels are known: a save is sent with its channels dropped if they
    /// no longer exist.
    func syncWithShareExtension(scope: String, channels: [ChannelSummary], while isCurrent: () -> Bool) async {
        try? snapshots?.save(ChannelSnapshot(scope: scope, channels: channels))
        guard let outbox else { return }
        let result = await outbox.send(scope: scope, knownChannelIDs: Set(channels.map(\.id)), using: client, while: isCurrent)
        guard isCurrent() else { return }
        if let reason = result.refusal {
            show("A video you shared while offline couldn’t be saved. \(reason)", untilDismissed: true)
        }
        if result.sent > 0 { await reload() }
    }

    func apply(_ filter: InspirationFilter) async {
        guard filter != self.filter else { return }
        self.filter = filter
        restart()
        await reload()
    }

    func refreshOnAppear() async {
        if phase == .loaded, let loadedAt, Date().timeIntervalSince(loadedAt) < 30 { return }
        await reload()
    }

    /// Loads the first page. The videos already on screen stay until the new ones arrive.
    func reload() async {
        let started = owner
        await retryUnsyncedNotes()
        for send in Array(sends.values) { _ = await send.value }
        guard started == owner else { return }
        generation += 1
        let mine = generation
        isLoadingMore = false
        if items.isEmpty { phase = .loading }
        do {
            let result = try await client.list(page: 1, filter: filter)
            guard mine == generation else { return }
            items = result.results
            page = 1
            pageCount = result.pages
            lastPageMoved = false
            loadMoreFailed = false
            loadedAt = Date()
            phase = .loaded
        } catch {
            guard mine == generation, !Task.isCancelled else { return }
            if items.isEmpty { phase = .failed } else { show("Couldn’t refresh. Pull down to try again.") }
        }
    }

    func loadMore() async {
        guard phase == .loaded, canLoadMore, !isLoadingMore else { return }
        let mine = generation
        let repeatsLastPage = lastPageMoved
        let next = repeatsLastPage ? page : page + 1
        lastPageMoved = false
        isLoadingMore = true
        loadMoreFailed = false
        do {
            let result = try await client.list(page: next, filter: filter)
            guard mine == generation else { return }
            let known = Set(items.map(\.id))
            items += result.results.filter { !known.contains($0.id) }
            page = next
            pageCount = result.pages
        } catch {
            guard mine == generation else { return }
            lastPageMoved = lastPageMoved || repeatsLastPage
            loadMoreFailed = true
        }
        isLoadingMore = false
    }

    func save(_ url: URL) async throws {
        try await client.save(url)
        Task { await reload() }
    }

    func setUsed(_ id: String, _ used: Bool) async {
        await edit(id, change: InspirationChange(used: used), failure: "Couldn’t update this video. Try again.") {
            $0.usedAt = used ? Date() : nil
        }
    }

    func setChannel(_ id: String, _ channelID: String, on: Bool) async {
        guard let current = items.first(where: { $0.id == id }) else { return }
        var ids = current.channelIDs.filter { $0 != channelID }
        if on { ids.append(channelID) }
        await edit(id, change: InspirationChange(channelIDs: ids), failure: "Couldn’t change the channels. Try again.") {
            $0.channelIDs = ids
        }
    }

    /// Keeps what the person types and sends it a moment after they stop. Closing the sheet does not lose it.
    /// Typing back to the saved note sends nothing, unless another version is already on its way.
    func typeNote(_ id: String, _ text: String) {
        noteFlushes[id]?.cancel()
        guard sends[id] != nil || text != (items.first { $0.id == id }?.note ?? "") else {
            unsyncedNotes[id] = nil
            return
        }
        unsyncedNotes[id] = text
        noteFlushes[id] = Task { [weak self] in
            try? await Task.sleep(for: .seconds(1))
            guard !Task.isCancelled else { return }
            _ = await self?.sendNote(id)
        }
    }

    /// Sends the note now. False means the server did not take it; the text is still kept.
    @discardableResult
    func flushNote(_ id: String) async -> Bool {
        noteFlushes[id]?.cancel()
        return await sendNote(id)
    }

    private func sendNote(_ id: String) async -> Bool {
        guard let text = unsyncedNotes[id] else { return true }
        let mine = owner
        let saved = await send(id, InspirationChange(note: text))
        if saved, mine == owner, unsyncedNotes[id] == text { unsyncedNotes[id] = nil }
        return saved
    }

    func retryUnsyncedNotes() async {
        for id in Array(unsyncedNotes.keys) { await flushNote(id) }
    }

    /// Removes a video and offers to undo it.
    func remove(_ id: String) async {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        let item = items.remove(at: index)
        unsyncedNotes[id] = nil
        noteFlushes[id]?.cancel()
        let mine = owner, listed = generation
        do {
            try await client.remove(id)
            guard mine == owner else { return }
            lastPageMoved = true
            show("Removed from Inspiration", undo: item)
        } catch {
            guard mine == owner else { return }
            // A list loaded since then still has the video where it belongs.
            if listed == generation { insert(item) }
            show("Couldn’t remove this video. Try again.")
        }
    }

    func undoRemoval() async {
        guard let item = banner?.undo else { return }
        banner = nil
        let mine = owner, listed = generation
        do {
            let restored = try await client.restore(item.id)
            guard mine == owner else { return }
            // Only the server knows whether the video belongs under a filter.
            if listed == generation, filter == InspirationFilter() { insert(restored) } else { await reload() }
        } catch {
            guard mine == owner else { return }
            show("Couldn’t undo. Try again.")
        }
    }

    func dismissBanner() {
        banner = nil
    }

    private func edit(_ id: String, change: InspirationChange, failure: String, apply: (inout Inspiration) -> Void) async {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        if confirmed[id] == nil { confirmed[id] = items[index] }
        apply(&items[index])
        let mine = owner
        let saved = await send(id, change)
        guard mine == owner else { return }
        if saved { lastPageMoved = lastPageMoved || filter != InspirationFilter() } else { show(failure) }
    }

    /// Sends one change after the ones before it for the same video. Only the last answer is shown, so an
    /// earlier answer never takes back something chosen since; a refused change leaves what the server has.
    private func send(_ id: String, _ change: InspirationChange) async -> Bool {
        let previous = sends[id]
        let mine = owner
        if confirmed[id] == nil { confirmed[id] = items.first { $0.id == id } }
        let task = Task { [client] in
            _ = await previous?.value
            guard mine == owner else { return false }
            do {
                let updated = try await client.update(id, change)
                if mine == owner { confirmed[id] = updated }
                return true
            } catch {
                return false
            }
        }
        sends[id] = task
        let saved = await task.value
        if mine == owner, sends[id] == task {
            sends[id] = nil
            if let latest = confirmed.removeValue(forKey: id), let index = items.firstIndex(where: { $0.id == id }) {
                items[index] = latest
            }
        }
        return saved
    }

    private func insert(_ item: Inspiration) {
        guard !items.contains(where: { $0.id == item.id }) else { return }
        items.insert(item, at: items.firstIndex { $0.createdAt < item.createdAt } ?? items.endIndex)
    }

    private func restart() {
        generation += 1
        items = []
        page = 0
        pageCount = 0
        lastPageMoved = false
        isLoadingMore = false
        loadMoreFailed = false
        phase = .loading
    }

    /// `untilDismissed` is for news the person may not be on this tab to see.
    private func show(_ message: String, undo: Inspiration? = nil, untilDismissed: Bool = false) {
        let value = Banner(message: message, undo: undo)
        banner = value
        bannerTimer?.cancel()
        guard !untilDismissed else { return }
        bannerTimer = Task { [weak self] in
            try? await Task.sleep(for: .seconds(6))
            guard !Task.isCancelled, self?.banner == value else { return }
            self?.banner = nil
        }
    }
}
