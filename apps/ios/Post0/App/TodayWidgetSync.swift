import Foundation
import Post0Today
import UIKit
import WidgetKit

/// Keeps the Home Screen widgets' snapshot in step with the posts the app shows.
///
/// This is the only writer. What it writes holds no credentials: titles, times, platforms, what the server said about
/// each post and small pictures. A widget cannot refresh on its own, because the session lives in the app's web view and
/// sharing it would put it where a second process could read it. So a post whose time passed stays unconfirmed in the
/// widget until the app next loads the calendar.
@MainActor
final class TodayWidgetSync {
    /// Today and the three days after it, so a widget can move through midnight twice without the app running.
    static let snapshotDays = 4
    /// Pictures fetched in one update, nearest posts first. Each is a downscaled JPEG, so the folder stays small.
    private static let thumbnailLimit = 24
    private static let thumbnailPixels = 480

    private let store: TodayStore?
    private let reload: () -> Void
    private var task: Task<Void, Never>?

    init(store: TodayStore? = .appGroup(), reload: @escaping () -> Void = { WidgetCenter.shared.reloadAllTimelines() }) {
        self.store = store
        self.reload = reload
    }

    func historyDidChange(_ state: PublicationHistoryState) {
        switch state {
        case .idle: clear()
        case let .loaded(snapshot): update(snapshot, alwaysReload: false)
        case .loading, .failed: break
        }
    }

    /// Writes what the app last knew and asks the widgets to redraw, so they start from the app's last state.
    func appDidEnterBackground(_ state: PublicationHistoryState) {
        if case let .loaded(snapshot) = state { update(snapshot, alwaysReload: true) }
    }

    /// Signing out, switching workspace and deleting the account all end here: the widgets forget everything.
    func clear() {
        task?.cancel()
        task = nil
        if store?.clear() == true { reload() }
    }

    /// Waits for the write in flight, so tests can look at the files.
    func settle() async {
        await task?.value
    }

    private func update(_ history: PublicationSnapshot, alwaysReload: Bool) {
        guard let store else { return }
        task?.cancel()
        let now = Date()
        let rows = Self.rows(in: history, now: now, calendar: TodayCalendar.display(from: .autoupdatingCurrent))
        task = Task { [reload] in
            var changed = Self.write(rows, now: now, store: store)
            let missing = Self.missingThumbnails(for: rows, in: store)
            if !missing.isEmpty {
                for url in missing {
                    guard !Task.isCancelled else { return }
                    await Self.fetchThumbnail(url, into: store)
                }
                changed = Self.write(rows, now: now, store: store) || changed
            }
            guard !Task.isCancelled else { return }
            if changed || alwaysReload { reload() }
        }
    }

    // MARK: Rows to entries

    static func rows(in history: PublicationSnapshot, now: Date, calendar: Calendar) -> [PublicationRow] {
        let start = calendar.startOfDay(for: now)
        guard let end = calendar.date(byAdding: .day, value: snapshotDays, to: start) else { return [] }
        return history.rows.filter { start <= $0.publishTime && $0.publishTime < end }
            .sorted { ($0.publishTime, $0.id.rawValue) < ($1.publishTime, $1.id.rawValue) }
    }

    static func entries(from rows: [PublicationRow], thumbnailName: (URL) -> String?) -> [TodaySnapshot.Entry] {
        rows.map { row in
            TodaySnapshot.Entry(
                postID: row.id.rawValue,
                channelID: row.channel.id.rawValue,
                platform: platform(of: row.channel.platform),
                publishTime: row.publishTime,
                title: title(of: row),
                outcome: outcome(of: row.status),
                thumbnail: row.previewURL.flatMap(thumbnailName)
            )
        }
    }

    /// One line of the caption. An empty caption reaches the app as "Post <id>", which a widget shows as an untitled post instead.
    static func title(of row: PublicationRow) -> String {
        let line = row.preview.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return line == "Post \(row.id.rawValue)" ? "" : line
    }

    static func platform(of platform: PublicationPlatform) -> TodaySnapshot.Platform {
        switch platform {
        case let .supported(provider): TodaySnapshot.Platform(rawValue: provider.rawValue) ?? .other
        case .other: .other
        }
    }

    /// The server's word and nothing more: only published and failed are claims, everything else is still to be confirmed.
    static func outcome(of status: PublicationStatus) -> TodaySnapshot.Outcome {
        switch status {
        case .published: .published
        case .failed: .failed
        case .pending, .processing, .unknown: .pending
        }
    }

    // MARK: Files

    private static func write(_ rows: [PublicationRow], now: Date, store: TodayStore) -> Bool {
        let entries = entries(from: rows) { url in
            let name = TodayStore.thumbnailName(for: url)
            return store.hasThumbnail(named: name) ? name : nil
        }
        let changed = (try? store.save(TodaySnapshot(updatedAt: now, entries: entries))) ?? false
        store.removeThumbnails(except: Set(entries.compactMap(\.thumbnail)))
        return changed
    }

    private static func missingThumbnails(for rows: [PublicationRow], in store: TodayStore) -> [URL] {
        var seen = Set<URL>()
        return rows.compactMap(\.previewURL)
            .filter { seen.insert($0).inserted && !store.hasThumbnail(named: TodayStore.thumbnailName(for: $0)) }
            .prefix(thumbnailLimit)
            .map { $0 }
    }

    nonisolated private static func fetchThumbnail(_ url: URL, into store: TodayStore) async {
        guard let image = await PostThumbnail.load(url, maxSize: thumbnailPixels),
              let data = image.jpegData(compressionQuality: 0.7) else { return }
        try? store.writeThumbnail(data, named: TodayStore.thumbnailName(for: url))
    }
}
