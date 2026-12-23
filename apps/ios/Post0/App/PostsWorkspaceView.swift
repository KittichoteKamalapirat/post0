import AVFoundation
import ImageIO
import Post0Today
import SwiftUI

enum PostsTab: CaseIterable {
    case calendar, list, inspiration, analytics

    var title: String {
        switch self {
        case .calendar: "Calendar"
        case .list: "List"
        case .inspiration: "Inspiration"
        case .analytics: "Analytics"
        }
    }

    var identifier: String {
        switch self {
        case .calendar: "postsCalendarButton"
        case .list: "postsListButton"
        case .inspiration: "postsInspirationButton"
        case .analytics: "postsAnalyticsButton"
        }
    }
}

struct PostsWorkspaceView: View {
    @ObservedObject var model: AppModel
    @State private var showGroups = false
    let state: PublicationHistoryState
    let onSettings: () -> Void
    let drafts: [LocalDraft]
    let canCompose: Bool
    let onCompose: () -> Void
    let onRefresh: () async -> Void
    let onRefreshDrafts: () async -> Void
    let loadMonth: (PublicationWindow) async throws -> PublicationSnapshot
    /// A day to open in the calendar, set by a Home Screen widget tap and cleared once shown.
    @Binding var requestedDay: Date?
    let onManage: (PublicationRow) -> Void
    let onOpenDraft: (LocalDraft) -> Void
    let onDeleteDraft: (LocalDraft) -> Void
    var savedDraftRevision: Int = 0
    var draftRefreshError: String?

    @State private var filter = PostsFilter.all
    @State private var tab = PostsWorkspaceView.initialTab
    /// Calendar or List, whichever the Posts tab showed last.
    @State private var postsView = PostsWorkspaceView.initialTab
    @State private var showsSaveLink = false

    private static let preference = "posts.showCalendar"
    private static var fixture: Bool {
        ProcessInfo.processInfo.arguments.contains { $0.hasPrefix("-post0Fixture") }
    }
    private static var initialTab: PostsTab {
        let calendar = fixture
            ? ProcessInfo.processInfo.arguments.contains("-post0CalendarFirst")
            : UserDefaults.standard.object(forKey: preference) as? Bool ?? true
        return calendar ? .calendar : .list
    }
    private var showsCalendar: Bool { tab == .calendar }
    @State private var selectedDay = Date.now
    @State private var showingDay = false
    @State private var draftToDelete: LocalDraft?

    private let createButtonSpace: CGFloat = 76

    /// The bottom tabs. Calendar and List are two views of the same posts, so they share the Posts tab.
    private enum Section: Hashable { case posts, inspiration, analytics }

    private var section: Section {
        switch tab {
        case .calendar, .list: .posts
        case .inspiration: .inspiration
        case .analytics: .analytics
        }
    }

    private var sectionSelection: Binding<Section> {
        Binding(get: { section }, set: { chosen in
            switch chosen {
            case .posts: if section != .posts { tab = postsView }
            case .inspiration: tab = .inspiration
            case .analytics: tab = .analytics
            }
        })
    }

    var body: some View {
        TabView(selection: sectionSelection) {
            page(.posts)
                .tabItem { Label("Posts", systemImage: "calendar").environment(\.symbolVariants, .none) }
                .tag(Section.posts)
            page(.inspiration)
                .tabItem { Label("Inspiration", systemImage: "bookmark").environment(\.symbolVariants, .none) }
                .tag(Section.inspiration)
            page(.analytics)
                .tabItem { Label("Analytics", systemImage: "chart.bar").environment(\.symbolVariants, .none) }
                .tag(Section.analytics)
        }
        .tint(Post0Design.ink)
        .onChange(of: tab) { _, tab in
            if tab == .calendar || tab == .list { postsView = tab }
        }
        .task(id: requestedDay) {
            guard let day = requestedDay else { return }
            tab = .calendar
            selectedDay = day
            showingDay = true
            requestedDay = nil
        }
        .onAppear { Post0Analytics.screen("Posts " + tab.title.lowercased()) }
        .onChange(of: tab) { _, tab in Post0Analytics.screen("Posts " + tab.title.lowercased()) }
        .onChange(of: tab == .list && filter == .drafts) { _, visible in
            if visible { Task { await onRefreshDrafts() } }
        }
        .onChange(of: model.opensInspiration, initial: true) { _, requested in
            guard requested else { return }
            tab = .inspiration
            model.opensInspiration = false
        }
        .onChange(of: drafts) {
            if let draftToDelete, !drafts.contains(draftToDelete) { self.draftToDelete = nil }
        }
        .sheet(isPresented: $showsSaveLink) { SaveLinkSheet(library: model.inspiration) }
        .alert(draftToDelete?.syncStatus == .synced ? "Delete draft?" : "Discard unsynced changes?", isPresented: Binding(
            get: { draftToDelete != nil },
            set: { if !$0 { draftToDelete = nil } }
        ), presenting: draftToDelete) { draft in
            Button(draft.syncStatus == .synced ? "Delete draft" : "Discard changes", role: .destructive) {
                if drafts.contains(draft) { onDeleteDraft(draft) }
            }
            Button("Cancel", role: .cancel) {}
        } message: { draft in
            Text(draft.syncStatus == .synced
                 ? "This draft will be removed from your workspace on every device."
                 : "Only the copy on this device will be removed. Any previously synced version will remain.")
        }
    }

    @ViewBuilder
    private func page(_ shown: Section) -> some View {
        if section == shown {
            content
                .padding(.bottom, showsCalendar ? createButtonSpace : 0)
                .overlay(alignment: .bottomTrailing) { if shown != .analytics { createButton } }
                .background(Post0Design.canvas.ignoresSafeArea())
                .foregroundStyle(Post0Design.ink)
        } else {
            Post0Design.canvas.ignoresSafeArea()
        }
    }

    private var content: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                if section == .posts {
                    viewButton(.calendar)
                    viewButton(.list)
                } else {
                    Text(tab.title).font(.headline).accessibilityAddTraits(.isHeader)
                }
            }
            .frame(minHeight: 56)
            .padding(.horizontal, Post0Design.touchTarget)
            .frame(maxWidth: .infinity)
            .overlay(alignment: .leading) {
                Button(action: onSettings) {
                    Image(systemName: "gearshape")
                        .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                }
                .accessibilityLabel("Settings")
                .accessibilityIdentifier("settingsButton")
            }
            .buttonStyle(.plain)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
            .padding(.horizontal, 12)
            .overlay(alignment: .bottom) { Divider() }
            .overlay(alignment: .trailing) {
                if tab == .analytics {
                    EmptyView()
                } else if tab == .inspiration {
                    if !model.accounts.isEmpty {
                        InspirationChannelMenu(library: model.inspiration, channels: inspirationChannels)
                            .padding(.trailing, 12)
                    }
                } else if canFilter {
                    Button { showGroups = true } label: {
                        Image(systemName: model.channelFilter == nil
                              ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                            .frame(width: 44, height: 44)
                    }
                    .padding(.trailing, 12)
                    .accessibilityLabel("Filter channels")
                    .accessibilityValue(model.channelFilter?.name ?? "All channels")
                    .accessibilityIdentifier("filterChannels")
                }
            }
            .sheet(isPresented: $showGroups) { ChannelGroupSheet(model: model) }
            if canFilter, let selected = model.channelFilter {
                HStack(spacing: 0) {
                    Button(selected.name) { showGroups = true }
                        .lineLimit(1).padding(.leading, 16).frame(minHeight: 44)
                    Button { model.channelFilter = nil } label: {
                        Image(systemName: "xmark").font(.caption.bold()).frame(width: 44, height: 44)
                    }.accessibilityLabel("Clear channel filter")
                }
                .font(.subheadline.weight(.medium))
                .background(Post0Design.quietFill, in: Capsule())
                .padding(.horizontal, 16).padding(.top, 6)
            }
            if showsCalendar {
                CalendarAgenda(channelIDs: model.channelFilter?.ids, selection: $selectedDay, showingDay: $showingDay, state: state,
                               sharesPlatform: model.accounts.count != Set(model.accounts.map(\.provider)).count,
                               loadMonth: loadMonth, onRefresh: onRefresh, onManage: onManage)
            } else if tab == .inspiration {
                InspirationView(library: model.inspiration, channels: inspirationChannels, bottomInset: createButtonSpace)
            } else if tab == .analytics {
                AnalyticsView(channels: model.accounts.filter(\.provider.sharesAnalytics).map(\.summary)) {
                    try await model.analytics(channelID: $0, days: $1)
                }
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        filters
                        if filter == .drafts {
                            draftList
                        } else {
                            PublicationContent(state: state, refresh: onRefresh) { snapshot in
                                let rows = filter.publications(in: snapshot.rows).filter { model.channelFilter?.ids.contains($0.channel.id.rawValue) ?? true }
                                if rows.isEmpty {
                                    emptyList
                                } else {
                                    PublicationCards(rows: rows, onManage: onManage)
                                }
                                VStack(spacing: 2) {
                                    let style = Date.FormatStyle(date: .abbreviated, time: .omitted,
                                                                 calendar: PostsMonth.displayCalendar(from: .current))
                                    Text("\(snapshot.window.start.formatted(style)) – \(snapshot.window.end.formatted(style))")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                    Button("Browse other dates in Calendar") {
                                        selectedDay = snapshot.window.start
                                        tab = .calendar
                                    }
                                    .font(.subheadline.weight(.medium))
                                    .frame(minHeight: 44)
                                    .accessibilityIdentifier("browseMorePosts")
                                }
                                .frame(maxWidth: .infinity)
                            }
                        }
                    }
                    .padding(.horizontal, Post0Design.pagePadding)
                    .padding(.vertical, 16)
                    .padding(.bottom, createButtonSpace)
                    .frame(maxWidth: 640)
                    .frame(maxWidth: .infinity)
                }
                .accessibilityIdentifier("publicationHistory")
                .refreshable { await onRefresh() }
            }
        }
        .onChange(of: savedDraftRevision) {
            tab = .list
            filter = .drafts
        }
    }

    private var canFilter: Bool {
        section == .posts && !model.accounts.isEmpty && (showsCalendar || filter != .drafts)
    }

    private var inspirationChannels: [ChannelSummary] { model.accounts.map(\.summary) }

    private var createButton: some View {
        let saving = tab == .inspiration
        let enabled = saving || canCompose
        return Button(action: saving ? { showsSaveLink = true } : onCompose) {
            Image(systemName: "plus")
                .font(.title2.weight(.semibold))
                .foregroundStyle(Post0Design.actionText)
                .frame(width: 56, height: 56)
                .background(Post0Design.actionFill, in: Circle())
                .shadow(color: .black.opacity(0.18), radius: 8, y: 4)
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.45)
        .accessibilityLabel(saving ? "Save a link" : "Create a post")
        .accessibilityIdentifier(saving ? "saveLinkButton" : "newPostButton")
        .padding(.horizontal, Post0Design.pagePadding)
        .padding(.vertical, 10)
    }

    private func viewButton(_ option: PostsTab) -> some View {
        let selected = tab == option
        return Button {
            tab = option
            if !Self.fixture {
                UserDefaults.standard.set(option == .calendar, forKey: Self.preference)
            }
        } label: {
            Text(option.title)
                .filterChip(selected: selected)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(option.title)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier(option.identifier)
    }

    private var filters: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach(PostsFilter.allCases, id: \.self) { option in
                    let selected = filter == option
                    Button {
                        filter = option
                    } label: {
                        HStack(spacing: 6) {
                            Text(option.rawValue)
                            if option == .drafts && !drafts.isEmpty {
                                Text("\(drafts.count)").font(.caption.bold())
                            }
                        }
                        .filterChip(selected: selected)
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selected ? .isSelected : [])
                    .accessibilityIdentifier("postsFilter.\(option.rawValue)")
                }
            }
            .padding(.horizontal, Post0Design.pagePadding)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -20)
    }

    private var emptyList: some View {
        Group {
            if filter == .all {
                PostsPlaceholder(title: "Your first post starts here",
                                 detail: "Choose photos or a video, then share now or pick a time.")
            } else {
                PostsPlaceholder(title: "No \(filter.rawValue.lowercased()) posts",
                                 detail: "Try another filter or browse by date in the calendar.")
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("publicationHistoryEmpty")
    }

    @ViewBuilder
    private var draftList: some View {
        if let draftRefreshError {
            HStack(spacing: 12) {
                Image(systemName: "icloud.slash").font(.title3)
                Text(draftRefreshError)
                    .font(.subheadline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button("Retry") { Task { await onRefresh() } }
                    .buttonStyle(.plain)
                    .underline()
                    .font(.subheadline.weight(.semibold))
                    .frame(minWidth: 44, minHeight: 44)
                    .accessibilityIdentifier("draftSyncRetry")
            }
            .padding(12)
            .postCard()
        }
        if drafts.isEmpty && draftRefreshError == nil {
            PostsPlaceholder(title: "No drafts yet", detail: "Save a post to finish it later on your phone or the web.")
        } else {
            LazyVStack(spacing: 12) {
                ForEach(drafts) { draft in
                    HStack(spacing: 0) {
                        Button { onOpenDraft(draft) } label: {
                            HStack(spacing: 14) {
                                PostThumbnail(url: draft.previewURL, hasVideo: draft.hasVideo,
                                              count: draft.photoCount, fallback: nil)
                                    .id(draft.updatedAt)
                                VStack(alignment: .leading, spacing: 7) {
                                    Text(verbatim: draft.text.isEmpty ? "Untitled post" : draft.text)
                                        .font(.headline)
                                        .lineLimit(2)
                                    Text(draft.updatedAt, format: .dateTime.month(.abbreviated).day().hour().minute())
                                        .font(.footnote)
                                        .foregroundStyle(.secondary)
                                    Label(draft.statusLabel, systemImage: syncIcon(draft.syncStatus))
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(syncColor(draft.syncStatus))
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .contentShape(Rectangle())
                        }
                        .disabled(!canCompose || !draft.isEditable)
                        .accessibilityIdentifier("draftRow.\(draft.id.uuidString)")
                        if draft.syncStatus == .webOnly {
                            if let url = try? AppConfiguration.bundled().session.frontendBaseURL.appendingPathComponent("launches") {
                                Link(destination: url) {
                                    Image(systemName: "arrow.up.right.square").frame(width: 44, height: 44)
                                }
                                .accessibilityLabel("Open Post0 on the web to edit this draft")
                            }
                        } else {
                            Menu {
                                if draft.syncStatus == .pending {
                                    Button("Retry sync", systemImage: "arrow.clockwise") {
                                        Task { await onRefresh() }
                                    }
                                }
                                Button(draft.syncStatus == .synced ? "Delete draft" : "Discard changes",
                                       systemImage: "trash", role: .destructive) { draftToDelete = draft }
                            } label: {
                                Image(systemName: "ellipsis").frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                            }
                            .accessibilityLabel("Draft options")
                        }
                    }
                    .buttonStyle(.plain)
                    .padding(12)
                    .postCard()
                }
            }
        }
    }

    private func syncIcon(_ status: DraftSyncStatus) -> String {
        switch status {
        case .synced: "checkmark.icloud"
        case .conflict, .failed: "exclamationmark.icloud"
        case .webOnly: "globe"
        case .device: "iphone"
        case .needsChannel: "person.crop.circle.badge.plus"
        case .pending: "arrow.up.icloud"
        }
    }

    private func syncColor(_ status: DraftSyncStatus) -> Color {
        switch status {
        case .synced: PublicationStatus.published.tint
        case .conflict, .failed: PublicationStatus.failed.tint
        default: .secondary
        }
    }
}

struct PostsPlaceholder: View {
    let title: String
    let detail: String
    var pose: SeagullMascot.Pose = .cheering

    var body: some View {
        VStack(spacing: 10) {
            SeagullMascot(pose: pose, size: 132)
            Text(title).font(.title2.bold()).tracking(-0.6)
            Text(detail).font(.body).foregroundStyle(.secondary)
                .frame(maxWidth: 290)
                .fixedSize(horizontal: false, vertical: true)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.top, 28)
        .accessibilityElement(children: .combine)
    }
}

struct TryAgainButton: View {
    let identifier: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Label("Try again", systemImage: "arrow.clockwise")
                .font(.subheadline.weight(.semibold))
                .padding(.horizontal, Post0Design.pagePadding)
                .frame(minHeight: 44)
                .overlay(Capsule().strokeBorder(Post0Design.ink))
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(identifier)
    }
}

private struct PublicationContent<Content: View>: View {
    let state: PublicationHistoryState
    let refresh: () async -> Void
    @ViewBuilder let content: (PublicationSnapshot) -> Content

    var body: some View {
        if case .failed = state {
            retry(state.snapshot == nil ? "Couldn’t load your posts" : "Couldn’t refresh your posts")
        } else if state.snapshot == nil {
            VStack(spacing: 12) {
                ForEach(0..<4, id: \.self) { _ in
                    HStack(spacing: 14) {
                        RoundedRectangle(cornerRadius: 15).frame(width: 96, height: 104)
                        VStack(alignment: .leading, spacing: 14) {
                            Capsule().frame(width: 122, height: 12)
                            Capsule().frame(height: 16)
                            Capsule().frame(height: 12).frame(maxWidth: 154)
                        }
                    }
                    .foregroundStyle(.black.opacity(0.065))
                    .padding(12)
                    .postCard()
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Loading posts")
            .accessibilityIdentifier("publicationHistoryLoading")
        }
        if let snapshot = state.snapshot {
            if snapshot.omittedInvalidRowCount > 0 {
                retry("Some posts couldn’t be displayed")
            }
            content(snapshot)
        }
    }

    private func retry(_ message: String) -> some View {
        VStack(spacing: 18) {
            if state.snapshot == nil {
                PostsPlaceholder(title: message,
                                 detail: "Check your connection, then try again or pull down to refresh.",
                                 pose: .standing)
            } else {
                Label(message, systemImage: "exclamationmark.circle")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            TryAgainButton(identifier: "publicationHistoryRetry") { Task { await refresh() } }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("publicationHistoryFailure")
    }
}

private struct PublicationCards: View {
    let rows: [PublicationRow]
    let onManage: (PublicationRow) -> Void
    @State private var inspecting: PublicationRow?

    var body: some View {
        LazyVStack(spacing: 12) {
            ForEach(rows) { row in
                Button {
                    if row.canManageSchedule { onManage(row) } else { inspecting = row }
                } label: {
                    HStack(spacing: 14) {
                        PostThumbnail(row: row)
                        VStack(alignment: .leading, spacing: 8) {
                            ChannelLine(channel: row.channel)
                            Text(verbatim: row.preview)
                                .font(.headline)
                                .lineLimit(2)
                                .multilineTextAlignment(.leading)
                            ViewThatFits(in: .horizontal) {
                                HStack(spacing: 8) { metadata(row) }
                                VStack(alignment: .leading, spacing: 4) { metadata(row) }
                            }
                            .font(.caption)
                            if row.isRecurring {
                                Text("Projected recurring post").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.trailing, row.postURL == nil ? 0 : Post0Design.touchTarget)
                    .padding(12)
                    .postCard()
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint(row.canManageSchedule ? "Manage scheduled post" : "View post details")
                .accessibilityIdentifier("publicationRow.\(row.id.rawValue)")
                .overlay(alignment: .trailing) {
                    if let url = row.postURL {
                        Link(destination: url) {
                            Image(systemName: "arrow.up.right")
                                .font(.system(size: 14, weight: .medium))
                                .foregroundStyle(.secondary)
                                .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                                .contentShape(Rectangle())
                        }
                        .tint(Post0Design.ink)
                        .padding(.trailing, 8)
                        .accessibilityLabel("Open on \(row.channel.platform.title)")
                        .accessibilityIdentifier("openPublished.\(row.id.rawValue)")
                    }
                }
            }
        }
        .sheet(item: $inspecting) { row in
            PostDetails(row: row)
        }
    }

    @ViewBuilder
    private func metadata(_ row: PublicationRow) -> some View {
        PostStatusLabel(status: row.status)
        Text(row.publishTime, format: .dateTime.month(.abbreviated).day().hour().minute())
            .foregroundStyle(.secondary)
    }
}

struct ChannelLine: View {
    let channel: PublicationChannel

    var body: some View {
        HStack(spacing: 6) {
            if let asset = channel.platform.asset {
                ChannelIcon(asset: asset, size: 20)
                    .accessibilityLabel(channel.platform.title)
            } else {
                Text(channel.platform.title)
            }
            Text(verbatim: channel.name)
                .lineLimit(1)
        }
        .font(.subheadline.weight(.medium))
        .foregroundStyle(.secondary)
    }
}

private struct PostStatusLabel: View {
    let status: PublicationStatus

    var body: some View {
        HStack(spacing: 5) {
            Circle().fill(status.tint).frame(width: 6, height: 6)
            Text(status.title).fontWeight(.semibold)
        }
        .foregroundStyle(status == .published ? Post0Design.ink : status.tint)
        .fixedSize(horizontal: true, vertical: false)
    }
}

struct PostDetails: View {
    let row: PublicationRow
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if row.previewURL != nil || row.id.rawValue.hasPrefix("fixture-") {
                        PostThumbnail(row: row, expanded: true)
                    }
                    ChannelLine(channel: row.channel)
                    Text(verbatim: row.preview).font(.title3.weight(.semibold)).textSelection(.enabled)
                    HStack {
                        PostStatusLabel(status: row.status)
                        Spacer()
                        Text(row.publishTime, format: .dateTime.day().month(.abbreviated).year().hour().minute())
                            .foregroundStyle(.secondary)
                    }
                    .font(.subheadline)
                    if let url = row.postURL {
                        Link(destination: url) {
                            Label("Open on \(row.channel.platform.title)", systemImage: "arrow.up.right")
                                .font(.headline)
                                .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                                .foregroundStyle(Post0Design.actionText)
                                .background(Post0Design.actionFill, in: Capsule())
                        }
                        .accessibilityIdentifier("openPublishedDetail")
                    } else if row.status == .published {
                        Text("No direct link available for this post.")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    if let guidance {
                        Divider()
                        Text(guidance).foregroundStyle(.secondary)
                        if case .pending = row.status,
                           let url = try? AppConfiguration.bundled().session.frontendBaseURL.appendingPathComponent("launches") {
                            Link("Open web calendar", destination: url)
                                .font(.headline).frame(minHeight: 44)
                        }
                    }
                    Button {
                        UIPasteboard.general.string = row.preview
                        copied = true
                    } label: {
                        Label(copied ? "Copied preview" : "Copy caption preview",
                              systemImage: copied ? "checkmark" : "doc.on.doc")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .overlay(Capsule().strokeBorder(Post0Design.border))
                    }
                    .tint(Post0Design.ink)
                    .accessibilityIdentifier("copyPostPreview")
                }
                .frame(maxWidth: 520, alignment: .leading)
                .frame(maxWidth: .infinity)
                .padding(22)
            }
            .background(Post0Design.canvas)
            .navigationTitle("Post details")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }.tint(Post0Design.ink)
                }
            }
        }
    }

    private var guidance: String? {
        switch row.status {
        case .failed:
            "Check \(row.channel.platform.title) before trying again. If the post is missing, check the connection in Settings, then create a post for this channel only."
        case .unknown(.recurringProjection):
            "Manage this repeating schedule on the web."
        case .processing, .unknown:
            "Pull down on your posts to refresh. Check the channel before posting again to avoid duplicates."
        case .pending:
            "Manage this schedule in Post0 on the web."
        case .published: nil
        }
    }
}

struct PostThumbnail: View {
    let url: URL?
    let hasVideo: Bool
    let count: Int
    let fallback: String?
    var expanded = false
    var compact = false
    /// Fills the width of a month-grid item.
    var tile = false
    @State private var preview: UIImage?

    init(url: URL?, hasVideo: Bool, count: Int, fallback: String?) {
        self.url = url
        self.hasVideo = hasVideo
        self.count = count
        self.fallback = fallback
    }

    init(row: PublicationRow, expanded: Bool = false, compact: Bool = false, tile: Bool = false) {
        self.compact = compact
        self.tile = tile
        url = row.previewURL
        count = row.mediaCount
        hasVideo = row.hasVideo || row.id.rawValue == "fixture-scheduled"
        self.expanded = expanded
        fallback = switch row.id.rawValue {
        case "fixture-scheduled": "FixtureVideoCover"
        case "fixture-processing": "FixturePhoto1"
        case "fixture-published": "FixturePhoto2"
        case "fixture-live-tiktok": "FixturePhoto1"
        case "fixture-live-youtube": "FixturePhoto3"
        case "fixture-live-facebook": "FixtureVideoCover"
        case "fixture-live-threads": "FixturePhoto2"
        case "fixture-live-linkedin": "FixturePhoto1"
        case "fixture-live-x": "FixturePhoto3"
        case "fixture-live-instagram": "FixturePhoto2"
        case "fixture-failed": "FixturePhoto3"
        case let id where id.hasPrefix("fixture-grid-"):
            Self.fixtureImage(for: id)
        default: nil
        }
    }

    private static func fixtureImage(for id: String) -> String? {
        let names = ["CreatorLifestyle", "CreatorFood", "CreatorGaming", "CreatorBeauty", "CreatorFitness", "CreatorTravel"]
        guard let index = Int(id.dropFirst("fixture-grid-".count)), index >= 0 else { return nil }
        return names[index % names.count]
    }

    var body: some View {
        Post0Design.border.opacity(0.35)
            .frame(width: expanded || tile ? nil : compact ? 16 : 96, height: expanded ? 300 : tile ? 32 : compact ? 16 : 104)
            .frame(maxWidth: tile ? .infinity : nil)
            .overlay {
                if let preview {
                    Image(uiImage: preview).resizable().aspectRatio(contentMode: expanded ? .fit : .fill)
                } else if let fallback, url == nil {
                    Image(fallback).resizable().aspectRatio(contentMode: expanded ? .fit : .fill)
                } else {
                    Image(systemName: hasVideo ? "film" : count > 0 ? "photo" : "text.alignleft")
                        .font(compact ? .caption2 : .title2).foregroundStyle(.secondary)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: compact ? 3 : tile ? 6 : 15, style: .continuous))
            .overlay(alignment: .bottomLeading) {
                if !compact && !tile && (hasVideo || count > 1) {
                    HStack(spacing: 4) {
                        Image(systemName: hasVideo ? "play.fill" : "square.stack.fill")
                        if count > 1 { Text("\(count)") }
                    }
                    .font(.caption2.bold())
                    .foregroundStyle(.white)
                    .padding(.horizontal, 7)
                    .frame(height: 22)
                    .background(.black.opacity(0.65), in: Capsule())
                    .padding(7)
                }
            }
            .accessibilityHidden(true)
            .task(id: url) {
                preview = nil
                guard let url else { return }
                let image = await Self.load(url, maxSize: expanded ? 1280 : compact ? 64 : tile ? 160 : 360)
                if !Task.isCancelled { preview = image }
            }
    }

    nonisolated static func load(_ url: URL, maxSize: Int) async -> UIImage? {
        guard url.isFileURL || url.scheme == "https" else { return nil }
        if ["mp4", "mov", "m4v"].contains(url.pathExtension.lowercased()) {
            let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
            generator.appliesPreferredTrackTransform = true
            generator.maximumSize = CGSize(width: maxSize, height: maxSize)
            guard let result = try? await generator.image(at: .zero) else { return nil }
            return UIImage(cgImage: result.image)
        }
        let source: CGImageSource?
        if url.isFileURL {
            source = CGImageSourceCreateWithURL(url as CFURL, nil)
        } else {
            guard let (data, response) = try? await URLSession.shared.data(from: url),
                  let http = response as? HTTPURLResponse, http.statusCode == 200, !Task.isCancelled else { return nil }
            source = CGImageSourceCreateWithData(data as CFData, nil)
        }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSize
        ]
        guard let source, let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        else { return nil }
        return UIImage(cgImage: cgImage)
    }
}

private extension PublicationPlatform {
    var title: String {
        switch self {
        case .supported(let provider): provider.displayName
        case .other(let name): name
        }
    }

    var dotColor: Color {
        switch self {
        case .supported(.instagram): Post0Design.instagram
        case .supported(.pinterest): .red
        case .supported(.tiktok): Post0Design.tiktok
        case .supported(.youtube): Post0Design.youtube
        case .supported(.facebook), .supported(.linkedin): .blue
        case .supported(.threads), .supported(.x): Post0Design.ink
        case .other: Color.gray
        }
    }

    var asset: String? {
        switch self {
        case .supported(let provider): provider.badgeAssetName
        case .other: nil
        }
    }
}

private extension PublicationStatus {
    var title: String {
        switch self {
        case .pending: "Scheduled"
        case .processing: "Processing"
        case .published: "Published"
        case .failed: "Failed"
        case .unknown: "Unconfirmed"
        }
    }

    var tint: Color {
        switch self {
        case .pending: Post0Design.scheduled
        case .processing: Post0Design.attention
        case .published: Post0Design.success
        case .failed: Post0Design.failure
        case .unknown: .secondary
        }
    }
}

extension View {
    func filterChip(selected: Bool) -> some View {
        font(.subheadline.weight(.semibold))
            .padding(.horizontal, 16)
            .frame(minHeight: 40)
            .foregroundStyle(selected ? .white : Post0Design.ink)
            .background(selected ? Post0Design.ink : .white, in: Capsule())
            .overlay(Capsule().strokeBorder(selected ? .clear : Post0Design.border))
            .frame(minHeight: 44)
    }

    func postCard() -> some View {
        background(.white, in: RoundedRectangle(cornerRadius: 20))
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Post0Design.border.opacity(0.48)))
            .shadow(color: .black.opacity(0.025), radius: 4, y: 2)
    }
}

private struct CalendarAgenda: View {
    let channelIDs: [String]?
    @Binding var selection: Date
    @Binding var showingDay: Bool
    let state: PublicationHistoryState
    /// Two accounts on one platform look the same without their photos, so photos start on.
    let sharesPlatform: Bool
    let loadMonth: (PublicationWindow) async throws -> PublicationSnapshot
    let onRefresh: () async -> Void
    let onManage: (PublicationRow) -> Void

    @Environment(\.calendar) private var deviceCalendar
    private var calendar: Calendar { PostsMonth.displayCalendar(from: deviceCalendar) }
    @State private var showsMonths = true
    @State private var todayTap = 0
    @State private var remote: PublicationHistoryState = .idle
    @State private var request: MonthRequest?
    @State private var retryID = 0
    @AppStorage("calendar.month.photo") private var photoChoice = "auto"
    @AppStorage("calendar.month.media") private var showsMedia = true
    @AppStorage("calendar.month.group") private var groupsCrossPosts = true
    private var showsPhoto: Bool { photoChoice == "auto" ? sharesPlatform : photoChoice == "on" }

    private struct MonthRequest: Equatable {
        let window: PublicationWindow
        let observedAt: Date?
        let retryID: Int
    }

    var body: some View {
        let month = PostsMonth(containing: selection, calendar: calendar)
        let key = MonthRequest(window: month.gridWindow, observedAt: state.snapshot?.observedAt, retryID: retryID)
        let covered = state.snapshot.map(month.covered) ?? month.interval.contains(.now)
        let source = covered ? state : request == key ? remote : .idle
        let agenda = month.agenda((source.snapshot?.rows ?? []).filter { channelIDs?.contains($0.channel.id.rawValue) ?? true }, includingAdjacentDays: true)
        VStack(spacing: 0) {
            if showingDay {
                Button {
                    showingDay = false
                } label: {
                    Label(month.title(), systemImage: "chevron.backward")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                }
                .buttonStyle(.plain)
                .padding(.horizontal, Post0Design.pagePadding)
                .accessibilityIdentifier("calendarBackToMonth")
                ScrollView {
                    VStack(spacing: 16) {
                        Text(selection, format: .dateTime.weekday(.wide).month(.wide).day())
                            .font(.title.bold())
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityAddTraits(.isHeader)
                        PublicationContent(state: source, refresh: {
                            if covered { await onRefresh() } else { retryID += 1 }
                        }) { _ in
                            if let posts = agenda[calendar.startOfDay(for: selection)] {
                                PublicationCards(rows: posts, onManage: onManage)
                            } else {
                                Label("No posts on this day", systemImage: "calendar")
                                    .foregroundStyle(.secondary)
                                    .frame(maxWidth: .infinity, minHeight: 110)
                                    .postCard()
                                    .accessibilityIdentifier("calendarDayEmpty")
                            }
                        }
                    }
                    .padding(20)
                }
            } else {
                header(month).padding(.horizontal, 10)
                if showsMonths { monthStrip(month) }
                if case .failed = source {
                    Button("Couldn’t load posts. Try again") {
                        Task { if covered { await onRefresh() } else { retryID += 1 } }
                    }
                    .frame(minHeight: 44)
                    .accessibilityIdentifier("publicationHistoryRetry")
                } else if source.snapshot == nil {
                    ProgressView("Loading posts").accessibilityIdentifier("publicationHistoryLoading")
                } else if (source.snapshot?.omittedInvalidRowCount ?? 0) > 0 {
                    Text("Some posts couldn’t be displayed").font(.footnote)
                }
                HStack(spacing: 0) {
                    ForEach(0..<7, id: \.self) { index in
                        Text(month.weekdays[index])
                            .font(.caption.bold())
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, minHeight: 30)
                            .accessibilityHidden(true)
                    }
                }
                GeometryReader { proxy in
                    let height = max(78, floor((proxy.size.height - 1) / CGFloat(PostsMonth.visibleWeeks)) - 1)
                    ScrollView {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(minimum: 0), spacing: 1), count: 7), spacing: 1) {
                            ForEach(month.visibleDays, id: \.self) { date in
                                let current = calendar.isDate(date, equalTo: selection, toGranularity: .month)
                                day(date, posts: agenda[calendar.startOfDay(for: date)] ?? [],
                                    height: height, inMonth: current)
                            }
                        }
                        .padding(.vertical, 1)
                        .background(Post0Design.border)
                    }
                    .accessibilityIdentifier("publicationHistory")
                }
            }
        }
        .refreshable {
            if covered { await onRefresh() } else { retryID += 1 }
        }
        .task(id: key) {
            guard !covered else { return }
            request = key
            remote = .loading(previous: nil)
            do {
                let snapshot = try await loadMonth(key.window)
                guard !Task.isCancelled, request == key else { return }
                remote = .loaded(snapshot)
            } catch {
                guard !Task.isCancelled, request == key else { return }
                remote = .failed(previous: nil)
            }
        }
    }

    private func header(_ month: PostsMonth) -> some View {
        HStack(spacing: 0) {
            Button { showsMonths.toggle() } label: {
                HStack(spacing: 6) {
                    Text(month.title()).font(.headline).lineLimit(1).minimumScaleFactor(0.75)
                    Image(systemName: showsMonths ? "chevron.up" : "chevron.down")
                        .font(.caption.bold()).accessibilityHidden(true)
                }
                .padding(.leading, 6)
                .frame(minHeight: 44)
            }
            .accessibilityHint(showsMonths ? "Hide month picker" : "Show month picker")
            .accessibilityIdentifier("calendarMonth")
            Spacer()
            Menu {
                Toggle("Profile photo", isOn: Binding(get: { showsPhoto }, set: { photoChoice = $0 ? "on" : "off" }))
                Toggle("Media", isOn: $showsMedia)
                Toggle("Group cross-posts", isOn: $groupsCrossPosts)
            } label: {
                Image(systemName: "slider.horizontal.3").frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
            }
            .accessibilityLabel("View options")
            .accessibilityIdentifier("calendarViewOptions")
            Button("Today") {
                selection = .now
                todayTap += 1
            }
                .font(.subheadline.weight(.semibold))
                .frame(minWidth: 52, minHeight: 44)
                .accessibilityIdentifier("calendarTodayButton")
            Button {
                selection = calendar.date(byAdding: .month, value: -1, to: month.interval.start) ?? selection
            } label: {
                Image(systemName: "chevron.backward").frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
            }
            .accessibilityLabel("Previous month")
            .accessibilityIdentifier("previousMonthButton")
            Button { selection = month.interval.end } label: {
                Image(systemName: "chevron.forward").frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
            }
            .accessibilityLabel("Next month")
            .accessibilityIdentifier("nextMonthButton")
        }
        .buttonStyle(.plain)
    }

    private func monthStrip(_ month: PostsMonth) -> some View {
        let start = month.interval.start
        let year = calendar.component(.year, from: start)
        let names = calendar.shortStandaloneMonthSymbols
        let fullNames = calendar.standaloneMonthSymbols
        return ScrollViewReader { proxy in
            ScrollView(.horizontal) {
                LazyHStack(spacing: 8) {
                    ForEach((year - 5)...(year + 5), id: \.self) { y in
                        Text(String(y)).font(.subheadline.bold()).foregroundStyle(Post0Design.muted)
                        ForEach(1...12, id: \.self) { m in
                            if let date = calendar.date(from: DateComponents(year: y, month: m, day: 1)) {
                                let selected = date == start
                                Button { selection = date } label: {
                                    Text(names[m - 1])
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(selected ? Post0Design.actionText : Post0Design.ink)
                                        .padding(.horizontal, 14)
                                        .frame(minWidth: 56, minHeight: 32)
                                        .background(selected ? Post0Design.actionFill : .clear, in: Capsule())
                                        .overlay(Capsule().strokeBorder(selected ? .clear : Post0Design.ink.opacity(0.32)))
                                        .frame(minHeight: 44).contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("\(fullNames[m - 1]) \(String(y))")
                                .accessibilityAddTraits(selected ? .isSelected : [])
                                .accessibilityIdentifier("calendarPill.\(y).\(m)")
                                .id(date)
                            }
                        }
                    }
                }
                .padding(.horizontal, 12)
            }
            .scrollIndicators(.hidden)
            .frame(height: 44)
            .onAppear { proxy.scrollTo(start, anchor: .center) }
            .onChange(of: start) { _, date in proxy.scrollTo(date, anchor: .center) }
            .onChange(of: todayTap) { proxy.scrollTo(start, anchor: .center) }
        }
    }

    private func day(_ date: Date, posts: [PublicationRow], height: CGFloat, inMonth: Bool) -> some View {
        let today = calendar.isDateInToday(date)
        let number = calendar.component(.day, from: date)
        let platforms = PostsMonth.platforms(in: posts)
        let items = PostsMonth.items(in: posts, grouped: groupsCrossPosts)
        let capacity = max(1, Int((height - 30) / 34))
        let visible = items.count > capacity ? max(1, capacity - 1) : capacity
        return Button {
            selection = date
            showingDay = true
        } label: {
            VStack(spacing: 2) {
                Text("\(number)")
                    .font(.subheadline.weight(today ? .bold : .medium))
                    .foregroundStyle(today ? .white : inMonth ? Post0Design.ink : Post0Design.muted)
                    .frame(width: 25, height: 25)
                    .background(today ? Post0Design.ink : Color.clear, in: Circle())
                ForEach(items.prefix(visible), id: \.first?.id) { item in
                    CalendarItem(posts: item, photo: showsPhoto, media: showsMedia)
                }
                if items.count > visible {
                    Text("+\(items.count - visible)")
                        .font(.caption2.bold())
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 3)
            .padding(.top, 3)
            .frame(maxWidth: .infinity, minHeight: height, maxHeight: height, alignment: .top)
            .background(inMonth ? Post0Design.card : Post0Design.canvas)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(date, format: .dateTime.weekday(.wide).day().month(.wide)))
        .accessibilityValue(([posts.count == 1 ? "1 post" : "\(posts.count) posts"] + platforms.map(\.title)).joined(separator: ", "))
        .accessibilityHint("View posts for this day")
        .accessibilityIdentifier(inMonth ? "calendarDay.\(number)" : "calendarAdjacent.\(number)")
    }
}

/// One item in the month grid: a post, or a post saved for several channels at once. The media leads,
/// with small platform logos and the account's face on it; a post without media shows the face with
/// its logos on the corner. A count marks how many channels it goes to.
private struct CalendarItem: View {
    let posts: [PublicationRow]
    let photo: Bool
    let media: Bool

    var body: some View {
        let lead = posts[0]
        let thumbnail = PostThumbnail(row: lead, tile: true)
        let platforms = PostsMonth.platforms(in: posts)
        Group {
            if media && (thumbnail.url != nil || thumbnail.fallback != nil || thumbnail.count > 0) {
                thumbnail
                    .overlay(alignment: .bottomLeading) { logos(platforms).padding(2) }
                    .overlay(alignment: .bottomTrailing) {
                        if photo { face(lead.channel, size: 14).overlay(Circle().stroke(.white, lineWidth: 1)).padding(2) }
                    }
            } else {
                Group {
                    if photo {
                        face(lead.channel, size: 22)
                            .overlay(alignment: .bottomTrailing) { logos(platforms).offset(x: 5, y: 3) }
                    } else {
                        logos(platforms, size: 18)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 32, maxHeight: 32)
                .background(lead.channel.platform.dotColor.opacity(0.12), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            }
        }
        .overlay(alignment: .topTrailing) {
            if posts.count > 1 {
                Text("\(posts.count)")
                    .font(.system(size: 9, weight: .bold).monospacedDigit())
                    .foregroundStyle(.white)
                    .padding(.horizontal, 3)
                    .frame(minWidth: 14, minHeight: 14)
                    .background(Post0Design.ink, in: Capsule())
                    .overlay(Capsule().stroke(.white, lineWidth: 1))
                    .offset(x: 3, y: -3)
            }
        }
        .accessibilityHidden(true)
    }

    private func logos(_ platforms: [PublicationPlatform], size: CGFloat = 13) -> some View {
        HStack(spacing: -4) {
            ForEach(Array(platforms.prefix(2).enumerated()), id: \.offset) { _, platform in
                if let asset = platform.asset {
                    ChannelIcon(asset: asset, size: size)
                        .padding(1)
                        .background(.white, in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous))
                }
            }
        }
    }

    private func face(_ channel: PublicationChannel, size: CGFloat) -> some View {
        AsyncImage(url: channel.picture) { phase in
            if let image = phase.image {
                image.resizable().scaledToFill()
            } else {
                ZStack {
                    Circle().fill(Post0Design.quietFill)
                    Text(String(channel.name.prefix(1))).font(.system(size: size * 0.5, weight: .semibold))
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
    }
}

private struct ChannelGroupSheet: View {
    @ObservedObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var editor: ChannelGroup?
    @State private var base: ChannelGroupsSnapshot?
    @State private var expanded = Set<String>()
    @State private var dragScope = UUID().uuidString
    @State private var pendingMove: ChannelGroupsSnapshot?
    @State private var refreshing: AccountID?
    @State private var refreshingAll = false
    @State private var feedback: String?
    @State private var renaming: ConnectedAccount?
    @State private var proposedName = ""
    @State private var removing: ConnectedAccount?
    private var updating: Bool { refreshingAll || refreshing != nil }

    private func rename(_ account: ConnectedAccount) {
        proposedName = account.needsDisplayName ? "" : account.displayName
        renaming = account
    }

    private func refresh(_ account: ConnectedAccount? = nil) {
        let channels = account.map { [$0] } ?? model.accounts
        refreshing = account?.id
        refreshingAll = account == nil
        feedback = nil
        Task {
            defer { refreshing = nil; refreshingAll = false }
            do {
                let count = try await model.refreshChannelInfo(channels)
                if count == 1, let account,
                   let updated = model.accounts.first(where: { $0.id == account.id }),
                   updated.needsDisplayName {
                    rename(updated)
                }
                feedback = count == channels.count
                    ? (account == nil ? "All channels refreshed." : "Channel info refreshed.")
                    : "Refreshed \(count) of \(channels.count). Check channel connections in Settings."
            } catch { feedback = "Couldn’t refresh channel info. Try again." }
        }
    }

    @State private var savingMove = false
    @State private var moveFailed = false

    private func drop(_ items: [String], into target: String?) -> Bool {
        guard !savingMove, let payload = items.first, var snapshot = model.groupSnapshot else { return false }
        let parts = payload.components(separatedBy: "|")
        guard parts.count == 4, parts[0] == dragScope, parts[1] == String(snapshot.revision),
              let index = Int(parts[3]), model.accounts.indices.contains(index) else { return false }
        let source = parts[2].isEmpty ? nil : parts[2]
        let id = model.accounts[index].id.rawValue
        let count = snapshot.groups.count
        guard snapshot.move(channel: id, from: source, to: target) else { return false }
        if snapshot.groups.count < count { pendingMove = snapshot }
        else { saveMove(snapshot) }
        return true
    }

    private func saveMove(_ snapshot: ChannelGroupsSnapshot) {
        savingMove = true
        Task {
            defer { savingMove = false }
            do { try await model.requestGroups(snapshot) }
            catch { moveFailed = true }
        }
    }

    private var groups: [ChannelGroup] { model.groupSnapshot?.groups ?? [] }
    private var ungrouped: [ConnectedAccount] {
        model.accounts.filter { account in !groups.contains { $0.ids.contains(account.id.rawValue) } }
    }

    private var channelList: some View {
        List {
            Button("All channels") { model.channelFilter = nil; dismiss() }
            if !model.accounts.isEmpty {
                Button { refresh() } label: {
                    HStack {
                        Label("Refresh all channels", systemImage: "arrow.clockwise")
                        if refreshingAll { ProgressView() }
                    }
                }.disabled(updating || !model.accounts.contains(where: { $0.canRefreshInfo }))
                if let feedback { Text(feedback).font(.footnote).foregroundStyle(.secondary) }
            }
            if model.groupLoadFailed {
                Button("Retry loading groups") { Task { await model.refreshGroups() } }
            }
            if !groups.isEmpty {
                Section("Groups") {
                    ForEach(groups) { group in
                        let members = group.members(in: model.accounts)
                        HStack {
                            Button {
                                if !expanded.insert(group.id).inserted { expanded.remove(group.id) }
                                storeExpanded()
                            } label: {
                                Image(systemName: expanded.contains(group.id) ? "chevron.down" : "chevron.right")
                                    .frame(width: 28, height: 44)
                            }.accessibilityLabel("Expand or collapse \(group.name)")
                            Button {
                                model.channelFilter = group
                                dismiss()
                            } label: {
                                HStack {
                                    if let first = members.first { photo(first) }
                                    VStack(alignment: .leading) {
                                        Text(group.name).font(.headline).lineLimit(1)
                                        HStack {
                                            ForEach(members.prefix(3)) { member in
                                                ChannelIcon(asset: member.provider.badgeAssetName, size: 29)
                                            }
                                            if members.count > 3 { Text("+\(members.count - 3)") }
                                        }
                                        if members.count != group.ids.count { Text("Includes web-only channels").font(.caption) }
                                        if members.contains(where: { $0.availability != .ready }) {
                                            Label("Needs attention", systemImage: "exclamationmark.circle").font(.caption)
                                        }
                                    }
                                    Spacer()
                                }.contentShape(Rectangle())
                            }.disabled(members.isEmpty)
                            Button { edit(group) } label: {
                                Image(systemName: "ellipsis").frame(width: 36, height: 44)
                            }.accessibilityLabel("Edit \(group.name)")
                        }
                        .buttonStyle(.borderless)
                        .dropDestination(for: String.self) { items, _ in drop(items, into: group.id) }
                        if expanded.contains(group.id) {
                            ForEach(members) { account in row(account, source: group.id).padding(.leading, 12) }
                        }
                    }
                }
            }
            if !groups.isEmpty {
                Text("Drop here to remove from a group").font(.footnote)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .contentShape(Rectangle())
                    .dropDestination(for: String.self) { items, _ in drop(items, into: nil) }
            }
            if !ungrouped.isEmpty {
                Section(groups.isEmpty ? "Channels" : "Ungrouped") {
                    ForEach(ungrouped) { account in row(account) }
                }
            }
        }
    }

    private var actionsList: some View {
        channelList
            .alert("Rename channel", isPresented: Binding(
                get: { renaming != nil }, set: { if !$0 { renaming = nil } }
            ), presenting: renaming) { account in
                TextField("Display name", text: $proposedName)
                Button("Cancel", role: .cancel) {}
                Button("Save") {
                    let name = proposedName
                    refreshing = account.id
                    Task {
                        defer { refreshing = nil }
                        do { try await model.renameChannel(account, name: name); feedback = "Channel renamed." }
                        catch { feedback = "Couldn’t rename channel." }
                    }
                }
            } message: { account in
                Text(account.needsDisplayName
                    ? "Pinterest supplied only a username. Choose a name for Post0. Refreshing will keep it."
                    : "Only visible in Post0. Clear the name to use the platform name.")
            }
            .alert("Remove channel?", isPresented: Binding(
                get: { removing != nil }, set: { if !$0 { removing = nil } }
            ), presenting: removing) { account in
                Button("Cancel", role: .cancel) {}
                Button("Remove", role: .destructive) {
                    guard let scope = model.onboardingOwnerScope else { return }
                    refreshing = account.id
                    Task {
                        defer { refreshing = nil }
                        do { try await model.removeChannel(account.id, scope: scope) }
                        catch { feedback = "Couldn’t remove channel." }
                    }
                }
            } message: { account in
                Text("This disconnects \(account.displayName) and removes its drafts, scheduled posts and post history from Post0. Published posts stay online.")
            }
    }

    var body: some View {
        NavigationStack {
            actionsList
            .tint(Post0Design.ink)
            .navigationTitle("Channels").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button("Create group") { edit(ChannelGroup(id: UUID().uuidString, name: "", ids: [])) }
                        .disabled(model.groupSnapshot == nil)
                }
            }
            .task {
                await model.refreshGroups()
                expanded = Set(UserDefaults.standard.stringArray(forKey: expansionKey) ?? [])
            }
            .onChange(of: model.accounts) { dragScope = UUID().uuidString }
            .alert("Remove the last channel and delete this group?", isPresented: Binding(
                get: { pendingMove != nil }, set: { if !$0 { pendingMove = nil } }
            ), presenting: pendingMove) { snapshot in
                Button("Move channel", role: .destructive) { saveMove(snapshot) }
                Button("Cancel", role: .cancel) {}
            }
            .alert("Could not move channel. Check the latest groups and try again.", isPresented: $moveFailed) {
                Button("OK") {}
            }
            .sheet(item: $editor) { group in
                if let base { ChannelGroupEditor(model: model, base: base, group: group) }
            }
        }
    }

    private var expansionKey: String { "expandedChannelGroups." + (model.onboardingOwnerScope ?? "") }
    private func storeExpanded() { UserDefaults.standard.set(Array(expanded), forKey: expansionKey) }
    private func edit(_ group: ChannelGroup) { base = model.groupSnapshot; editor = group }

    private func photo(_ account: ConnectedAccount) -> some View {
        AsyncImage(url: account.profileImageURL) { phase in
            if let image = phase.image { image.resizable().scaledToFill() }
            else { Text(String(account.displayName.prefix(1))).font(.headline) }
        }.frame(width: 40, height: 40).background(Post0Design.quietFill).clipShape(Circle())
    }

    private func row(_ account: ConnectedAccount, source: String? = nil) -> some View {
        let index = model.accounts.firstIndex(where: { $0.id == account.id }) ?? -1
        return HStack(spacing: 4) {
            Button {
                model.channelFilter = ChannelGroup(id: "account:" + account.id.rawValue, name: account.displayName, ids: [account.id.rawValue])
                dismiss()
            } label: {
                HStack {
                    photo(account)
                    VStack(alignment: .leading) {
                        Text(account.displayName).font(.headline).lineLimit(1)
                        if let handle = account.handle, !handle.isEmpty {
                            Text(handle.hasPrefix("@") ? handle : "@" + handle).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                        }
                        if account.availability != .ready { Text("Needs attention").font(.caption) }
                    }
                    Spacer()
                    if refreshing == account.id { ProgressView() }
                    ChannelIcon(asset: account.provider.badgeAssetName, size: 29)
                        .accessibilityLabel(account.provider.displayName)
                }.contentShape(Rectangle())
            }
            .accessibilityIdentifier("filterChannel." + account.id.rawValue)
            .draggable("\(dragScope)|\(model.groupSnapshot?.revision ?? -1)|\(source ?? "")|\(index)")
            Menu {
                Button("Refresh channel info", systemImage: "arrow.clockwise") { refresh(account) }
                    .disabled(!account.canRefreshInfo)
                Button("Rename channel", systemImage: "pencil") { rename(account) }
                if model.session.state == .authenticated {
                    Button("Reconnect", systemImage: "link") {
                        dismiss()
                        model.beginProviderConnection(account.provider)
                    }
                }
                Button("Remove channel", systemImage: "trash", role: .destructive) { removing = account }
            } label: {
                Image(systemName: "ellipsis").frame(width: 40, height: 44)
            }
            .accessibilityLabel("Options for \(account.displayName) on \(account.provider.displayName)")
            .disabled(updating)
        }
        .buttonStyle(.borderless)
    }
}

private struct ChannelGroupEditor: View {
    @ObservedObject var model: AppModel
    let base: ChannelGroupsSnapshot
    @State var group: ChannelGroup
    @Environment(\.dismiss) private var dismiss
    @State private var saving = false
    @State private var deleting = false
    @State private var failed = false
    private var existing: Bool { base.groups.contains { $0.id == group.id } }
    private var name: String { group.name.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            Form {
                TextField("Group name", text: $group.name)
                if group.ids.count > 1 {
                    Picker("Group photo", selection: Binding(
                        get: { group.ids.first ?? "" },
                        set: { id in group.ids = [id] + group.ids.filter { $0 != id } }
                    )) {
                        ForEach(group.ids, id: \.self) { id in
                            if let item = model.accounts.first(where: { $0.id.rawValue == id }) {
                                Text("\(item.displayName) · \(item.provider.displayName)").tag(id)
                            } else { Text("Web-only channel").tag(id) }
                        }
                    }
                }
                Section {
                    ForEach(model.accounts) { account in
                        let id = account.id.rawValue
                        Button {
                            if group.ids.contains(id) { group.ids.removeAll { $0 == id } }
                            else { group.ids.append(id) }
                        } label: {
                            HStack {
                                ChannelIcon(asset: account.provider.badgeAssetName, size: 29)
                                VStack(alignment: .leading) {
                                    Text(account.displayName)
                                    if let handle = account.handle { Text(handle).font(.caption) }
                                }
                                Spacer()
                                if group.ids.contains(id) { Image(systemName: "checkmark") }
                            }
                        }
                    }
                } footer: {
                    Text("Shared with this workspace. The first selected channel supplies the photo. Web-only channels stay in the group.")
                }
                if existing {
                    Button("Delete group", role: .destructive) { deleting = true }
                        .confirmationDialog("Channels will stay connected.", isPresented: $deleting, titleVisibility: .visible) {
                            Button("Delete group", role: .destructive) { save(delete: true) }
                        }
                }
            }.disabled(saving)
            .navigationTitle(existing ? "Edit group" : "Create group").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(saving) }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save(delete: false) }
                        .disabled(saving || name.isEmpty || name.count > 60 || group.ids.isEmpty)
                }
            }
            .interactiveDismissDisabled(saving)
            .alert("Could not save group", isPresented: $failed) {
                Button("OK") { if model.groupSnapshot != base { dismiss() } }
            } message: { Text("Check the latest groups and try again.") }
        }.tint(Post0Design.ink)
    }

    private func save(delete: Bool) {
        var snapshot = base
        group.name = name
        if delete { snapshot.groups.removeAll { $0.id == group.id } }
        else if let index = snapshot.groups.firstIndex(where: { $0.id == group.id }) { snapshot.groups[index] = group }
        else { snapshot.groups.append(group) }
        saving = true
        Task {
            defer { saving = false }
            do { try await model.requestGroups(snapshot); dismiss() }
            catch { failed = true }
        }
    }
}
