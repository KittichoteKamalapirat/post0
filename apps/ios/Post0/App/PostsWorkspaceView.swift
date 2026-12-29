import AVFoundation
import ImageIO
import Post0Today
import SwiftUI

enum PostsTab: CaseIterable {
    case calendar, list, inspiration, analytics, account

    var title: String {
        switch self {
        case .calendar: "Calendar"
        case .list: "List"
        case .inspiration: "Inspiration"
        case .analytics: "Analytics"
        case .account: "Account"
        }
    }

    var identifier: String {
        switch self {
        case .calendar: "postsCalendarButton"
        case .list: "postsListButton"
        case .inspiration: "postsInspirationButton"
        case .analytics: "postsAnalyticsButton"
        case .account: "postsAccountButton"
        }
    }
}

struct PostsWorkspaceView<Account: View, Destination: View>: View {
    @ObservedObject var model: AppModel
    @State private var showGroups = false
    let state: PublicationHistoryState
    @Binding var path: [AuthenticatedRoute]
    @ViewBuilder let account: () -> Account
    @ViewBuilder let destination: (AuthenticatedRoute) -> Destination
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

    private static var preference: String { "posts.showCalendar" }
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
    @Environment(\.dynamicTypeSize) private var typeSize

    private let createButtonSpace: CGFloat = 76

    /// The bottom tabs, with the names and order of the website's phone bar.
    /// Calendar and List are two views of the same posts, so they share the Posts tab.
    private enum Section: Hashable { case posts, ideas, grow, account }

    private var section: Section {
        switch tab {
        case .calendar, .list: .posts
        case .inspiration: .ideas
        case .analytics: .grow
        case .account: .account
        }
    }

    private var sectionSelection: Binding<Section> {
        Binding(get: { section }, set: { chosen in
            switch chosen {
            case .posts: if section != .posts { tab = postsView }
            case .ideas: tab = .inspiration
            case .grow: tab = .analytics
            case .account: tab = .account
            }
        })
    }

    var body: some View {
        TabView(selection: sectionSelection) {
            page(.posts)
                .tabItem { Label("Posts", systemImage: "calendar").environment(\.symbolVariants, .none) }
                .tag(Section.posts)
            page(.ideas)
                .tabItem { Label("Ideas", systemImage: "lightbulb").environment(\.symbolVariants, .none) }
                .tag(Section.ideas)
            page(.grow)
                .tabItem { Label("Grow", systemImage: "chart.line.uptrend.xyaxis").environment(\.symbolVariants, .none) }
                .tag(Section.grow)
            accountPage
                .tabItem { Label("Account", systemImage: "person").environment(\.symbolVariants, .none) }
                .tag(Section.account)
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
        .onAppear { Post0Analytics.screen(screenName) }
        .onChange(of: tab) { Post0Analytics.screen(screenName) }
        .onChange(of: path) { old, new in
            if new.isEmpty {
                Post0Analytics.screen(screenName)
                Task { await onRefreshDrafts() }
            } else if old.isEmpty, tab == .account {
                tab = postsView
            }
        }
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
        .sheet(isPresented: $showsSaveLink) {
            SaveLinkSheet(library: model.inspiration).presentationBackground(Post0Design.canvas)
        }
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

    /// Each page has its own stack, because Settings brings one and SwiftUI crashes when stacks are nested.
    @ViewBuilder
    private func page(_ shown: Section) -> some View {
        if section == shown {
            NavigationStack(path: $path) {
                content
                    .padding(.bottom, showsCalendar ? createButtonSpace : 0)
                    .overlay(alignment: .bottomTrailing) { createButton }
                    .background(Post0Design.canvas.ignoresSafeArea())
                    .foregroundStyle(Post0Design.ink)
                    .toolbar(.hidden, for: .navigationBar)
                    .navigationDestination(for: AuthenticatedRoute.self) { route in
                        destination(route).toolbar(.hidden, for: .tabBar)
                    }
            }
        } else {
            Post0Design.canvas.ignoresSafeArea()
        }
    }

    /// Settings is a page of its own here, so it has no plus button.
    @ViewBuilder
    private var accountPage: some View {
        if section == .account {
            account()
        } else {
            Post0Design.canvas.ignoresSafeArea()
        }
    }

    // Account keeps the name the settings sheet has always had in analytics.
    private var screenName: String {
        tab == .account ? "Settings" : "Posts " + tab.title.lowercased()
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
            .buttonStyle(.plain)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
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
                            .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
                    }
                    .padding(.trailing, 12)
                    .accessibilityLabel("Filter channels")
                    .accessibilityValue(model.channelFilter?.name ?? "All channels")
                    .accessibilityIdentifier("filterChannels")
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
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
                .padding(.horizontal, Post0Design.pagePadding).padding(.top, 6)
            }
            if showsCalendar {
                CalendarAgenda(channelIDs: model.channelFilter?.ids, selection: $selectedDay, showingDay: $showingDay, state: state,
                               sharesPlatform: model.accounts.count != Set(model.accounts.map(\.provider)).count,
                               bottomInset: createButtonSpace, loadMonth: loadMonth, onRefresh: onRefresh, onManage: onManage)
            } else if tab == .inspiration {
                InspirationView(library: model.inspiration, channels: inspirationChannels, bottomInset: createButtonSpace)
            } else if tab == .analytics {
                AnalyticsView(channels: model.accounts.filter(\.provider.sharesAnalytics).map(\.summary), bottomInset: createButtonSpace) {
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
                                VStack(alignment: .leading, spacing: 2) {
                                    let style = Date.FormatStyle(date: .abbreviated, time: .omitted,
                                                                 calendar: PostsMonth.displayCalendar(from: .current))
                                    Text("\(snapshot.window.start.formatted(style)) – \(snapshot.window.end.formatted(style))")
                                        .font(.caption)
                                        .foregroundStyle(Post0Design.muted)
                                    Button("Browse other dates in Calendar") {
                                        selectedDay = snapshot.window.start
                                        tab = .calendar
                                    }
                                    .font(.subheadline.weight(.medium))
                                    .frame(minHeight: 44)
                                    .accessibilityIdentifier("browseMorePosts")
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                    }
                    .padding(.horizontal, Post0Design.pagePadding)
                    .padding(.vertical, 16)
                    .frame(maxWidth: 640)
                    .frame(maxWidth: .infinity)
                }
                .contentMargins(.bottom, createButtonSpace, for: .scrollContent)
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
        return Button(action: saving ? { showsSaveLink = true } : onCompose) {
            Image(systemName: "plus")
                .font(.title2.weight(.semibold))
                .frame(width: 56, height: 56)
        }
        .buttonStyle(CreateButtonStyle())
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .disabled(!saving && !canCompose)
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
        .padding(.horizontal, -Post0Design.pagePadding)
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
            VStack(spacing: 12) {
                HStack(spacing: 12) {
                    Image(systemName: "icloud.slash").font(.title3)
                    Text(draftRefreshError)
                        .font(.subheadline)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                Button("Retry") { Task { await onRefresh() } }
                    .buttonStyle(Post0SecondaryButtonStyle())
                    .accessibilityIdentifier("draftSyncRetry")
            }
            .padding(12)
            .postCard()
        }
        if drafts.isEmpty && draftRefreshError == nil {
            PostsPlaceholder(title: "No drafts yet", detail: "Save a post to finish it later on your phone or the web.")
        } else {
            let large = typeSize.isAccessibilitySize
            let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 14))
            LazyVStack(spacing: 12) {
                ForEach(drafts) { draft in
                    HStack(spacing: 0) {
                        Button { onOpenDraft(draft) } label: {
                            layout {
                                PostThumbnail(url: draft.previewURL, hasVideo: draft.hasVideo,
                                              count: draft.photoCount, fallback: nil)
                                    .id(draft.updatedAt)
                                VStack(alignment: .leading, spacing: 7) {
                                    Text(verbatim: draft.text.isEmpty ? "Untitled post" : draft.text)
                                        .font(.headline)
                                        .lineLimit(large ? nil : 2)
                                    Text(draft.updatedAt, format: .dateTime.month(.abbreviated).day().hour().minute())
                                        .font(.footnote)
                                        .foregroundStyle(Post0Design.muted)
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
        default: Post0Design.muted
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
            Text(detail).font(.body).foregroundStyle(Post0Design.muted)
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
        }
        .buttonStyle(Post0SecondaryButtonStyle())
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
                        RoundedRectangle(cornerRadius: Post0Design.fieldRadius, style: .continuous)
                            .frame(width: 96, height: 104)
                        VStack(alignment: .leading, spacing: 14) {
                            Capsule().frame(width: 122, height: 12)
                            Capsule().frame(height: 16)
                            Capsule().frame(height: 12).frame(maxWidth: 154)
                        }
                    }
                    .foregroundStyle(Post0Design.quietFill)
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
                    .foregroundStyle(Post0Design.muted)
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
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let large = typeSize.isAccessibilitySize
        let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 14))
        LazyVStack(spacing: 12) {
            ForEach(rows) { row in
                Button {
                    if row.canManageSchedule { onManage(row) } else { inspecting = row }
                } label: {
                    layout {
                        PostThumbnail(row: row)
                        VStack(alignment: .leading, spacing: 8) {
                            ChannelLine(channel: row.channel)
                            Text(verbatim: row.preview)
                                .font(.headline)
                                .lineLimit(large ? nil : 2)
                                .multilineTextAlignment(.leading)
                            ViewThatFits(in: .horizontal) {
                                HStack(spacing: 8) { metadata(row) }
                                VStack(alignment: .leading, spacing: 4) { metadata(row) }
                            }
                            .font(.caption)
                            if row.isRecurring {
                                Text("Projected recurring post").font(.caption).foregroundStyle(Post0Design.muted)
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
                                .foregroundStyle(Post0Design.muted)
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
            .foregroundStyle(Post0Design.muted)
    }
}

struct ChannelLine: View {
    let channel: PublicationChannel
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        HStack(spacing: 6) {
            if let asset = channel.platform.asset {
                ChannelIcon(asset: asset, size: Post0Design.youtubeMinHeight)
                    .accessibilityLabel(channel.platform.title)
            } else {
                Text(channel.platform.title)
            }
            Text(verbatim: channel.name)
                .lineLimit(typeSize.isAccessibilitySize ? nil : 1)
        }
        .font(.subheadline.weight(.medium))
        .foregroundStyle(Post0Design.muted)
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
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var copied = false

    var body: some View {
        let large = typeSize.isAccessibilitySize
        let statusLayout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if row.previewURL != nil || row.id.rawValue.hasPrefix("fixture-") {
                        PostThumbnail(row: row, expanded: true)
                    }
                    ChannelLine(channel: row.channel)
                    Text(verbatim: row.preview).font(.title3.weight(.semibold)).textSelection(.enabled)
                    statusLayout {
                        PostStatusLabel(status: row.status)
                        if !large { Spacer() }
                        Text(row.publishTime, format: .dateTime.day().month(.abbreviated).year().hour().minute())
                            .foregroundStyle(Post0Design.muted)
                    }
                    .font(.subheadline)
                    if let url = row.postURL {
                        Link(destination: url) {
                            Label("Open on \(row.channel.platform.title)", systemImage: "arrow.up.right")
                        }
                        .buttonStyle(Post0PrimaryButtonStyle())
                        .accessibilityIdentifier("openPublishedDetail")
                    } else if row.status == .published {
                        Text("No direct link available for this post.")
                            .font(.subheadline).foregroundStyle(Post0Design.muted)
                    }
                    if let guidance {
                        Divider()
                        Text(guidance).foregroundStyle(Post0Design.muted)
                        if case .pending = row.status,
                           let url = try? AppConfiguration.bundled().session.frontendBaseURL.appendingPathComponent("launches") {
                            Link("Open web calendar", destination: url)
                                .buttonStyle(Post0SecondaryButtonStyle())
                        }
                    }
                    Button {
                        UIPasteboard.general.string = row.preview
                        copied = true
                    } label: {
                        Label(copied ? "Copied preview" : "Copy caption preview",
                              systemImage: copied ? "checkmark" : "doc.on.doc")
                    }
                    .buttonStyle(Post0SecondaryButtonStyle())
                    .accessibilityIdentifier("copyPostPreview")
                }
                .frame(maxWidth: 520, alignment: .leading)
                .frame(maxWidth: .infinity)
                .padding(Post0Design.pagePadding)
            }
            .background(Post0Design.canvas)
            .navigationTitle("Post details")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }.tint(Post0Design.ink)
                }
            }
        }
        .presentationBackground(Post0Design.canvas)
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
        let names = ["DishKimchiSoup", "DishCurryPot", "DishTomYumShrimp", "DishChristmasSoup", "DishSakuraSoup", "DishMushroomMeatball"]
        guard let index = Int(id.dropFirst("fixture-grid-".count)), index >= 0 else { return nil }
        return names[index % names.count]
    }

    private var image: UIImage? { preview ?? (url == nil ? fallback.flatMap { UIImage(named: $0) } : nil) }

    @ViewBuilder
    private var media: some View {
        if expanded, let image {
            Image(uiImage: image).resizable().scaledToFit()
                .frame(maxWidth: 300 * image.size.width / image.size.height)
        } else {
            Post0Design.border.opacity(0.35)
                .frame(width: expanded || tile ? nil : compact ? 16 : 96, height: expanded ? 300 : tile ? nil : compact ? 16 : 104)
                .frame(maxWidth: tile ? .infinity : nil)
                .overlay {
                    if let image {
                        Image(uiImage: image).resizable().scaledToFill()
                    } else {
                        Image(systemName: hasVideo ? "film" : count > 0 ? "photo" : "text.alignleft")
                            .font(compact ? .caption2 : .title2).foregroundStyle(Post0Design.muted)
                    }
                }
        }
    }

    var body: some View {
        media
            .clipShape(RoundedRectangle(cornerRadius: compact ? 3 : tile ? 6 : expanded ? Post0Design.heroRadius : Post0Design.fieldRadius,
                                        style: .continuous))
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
                    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                    .padding(7)
                }
            }
            .frame(maxWidth: expanded ? .infinity : nil)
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
        case .supported(.tiktok): Post0Design.tiktok
        case .supported(.youtube), .supported(.pinterest): Post0Design.youtube
        case .supported(.facebook), .supported(.linkedin): Post0Design.scheduled
        case .supported(.threads), .supported(.x): Post0Design.ink
        case .other: Post0Design.muted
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
        case .unknown: Post0Design.muted
        }
    }
}

extension View {
    func filterChip(selected: Bool) -> some View {
        font(.subheadline.weight(.semibold))
            .padding(.horizontal, 16)
            .frame(minHeight: 40)
            .foregroundStyle(selected ? Post0Design.actionText : Post0Design.ink)
            .background(selected ? Post0Design.actionFill : Post0Design.card, in: Capsule())
            .overlay(Capsule().strokeBorder(selected ? .clear : Post0Design.border))
            .frame(minHeight: 44)
    }

    func postCard() -> some View {
        let shape = RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous)
        return background(Post0Design.card, in: shape)
            .overlay(shape.strokeBorder(Post0Design.border.opacity(0.48)))
            .shadow(color: .black.opacity(0.025), radius: 4, y: 2)
    }
}

private struct CreateButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(isEnabled ? Post0Design.actionText : Post0Design.disabledText)
            .background(isEnabled ? Post0Design.actionFill : Post0Design.disabledFill, in: Circle())
            .shadow(color: .black.opacity(0.18), radius: 8, y: 4)
            .opacity(configuration.isPressed ? 0.6 : 1)
            .contentShape(Circle())
    }
}

private struct CalendarAgenda: View {
    let channelIDs: [String]?
    @Binding var selection: Date
    @Binding var showingDay: Bool
    let state: PublicationHistoryState
    /// Two accounts on one platform look the same without their photos, so photos start on.
    let sharesPlatform: Bool
    let bottomInset: CGFloat
    let loadMonth: (PublicationWindow) async throws -> PublicationSnapshot
    let onRefresh: () async -> Void
    let onManage: (PublicationRow) -> Void

    @Environment(\.calendar) private var deviceCalendar
    @Environment(\.dynamicTypeSize) private var typeSize
    private var calendar: Calendar { PostsMonth.displayCalendar(from: deviceCalendar) }
    @State private var showsMonths = true
    @State private var todayTap = 0
    @State private var remote: PublicationHistoryState = .idle
    @State private var request: MonthRequest?
    @State private var retryID = 0
    @AppStorage("calendar.month.photo") private var photoChoice = "auto"
    @AppStorage("calendar.month.media") private var showsMedia = true
    @AppStorage("calendar.month.group") private var groupsCrossPosts = true
    @AppStorage("calendar.week") private var showsWeek = false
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
                                    .foregroundStyle(Post0Design.muted)
                                    .frame(maxWidth: .infinity, minHeight: 110)
                                    .postCard()
                                    .accessibilityIdentifier("calendarDayEmpty")
                            }
                        }
                    }
                    .padding(Post0Design.pagePadding)
                }
                .contentMargins(.bottom, bottomInset, for: .scrollContent)
                .safeAreaInset(edge: .top, spacing: 0) { dayBar(month).post0PinnedBar(.top) }
            } else {
                let week = PostsWeek(containing: selection, calendar: calendar)
                header(month, week: week).padding(.leading, Post0Design.pagePadding).padding(.trailing, 12)
                if showsMonths { monthStrip(month) }
                Picker("Calendar view", selection: $showsWeek) {
                    Text("Month").tag(false)
                    Text("Week").tag(true)
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 240)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Post0Design.pagePadding)
                .padding(.vertical, 6)
                .accessibilityIdentifier("calendarViewMode")
                if case .failed = source {
                    Button("Couldn’t load posts. Try again") {
                        Task { if covered { await onRefresh() } else { retryID += 1 } }
                    }
                    .buttonStyle(Post0SecondaryButtonStyle())
                    .padding(.horizontal, Post0Design.pagePadding)
                    .accessibilityIdentifier("publicationHistoryRetry")
                } else if source.snapshot == nil {
                    ProgressView("Loading posts").accessibilityIdentifier("publicationHistoryLoading")
                } else if (source.snapshot?.omittedInvalidRowCount ?? 0) > 0 {
                    Text("Some posts couldn’t be displayed").font(.footnote).foregroundStyle(Post0Design.muted)
                }
                if showsWeek {
                    weekList(week, agenda: agenda)
                } else {
                    HStack(spacing: 0) {
                        ForEach(0..<7, id: \.self) { index in
                            Text(month.weekdays[index])
                                .font(.caption.bold())
                                .foregroundStyle(Post0Design.muted)
                                .frame(maxWidth: .infinity, minHeight: 30)
                                .accessibilityHidden(true)
                        }
                    }
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    GeometryReader { proxy in
                        let height = max(56, floor((proxy.size.height - 1) / CGFloat(PostsMonth.visibleWeeks)) - 1)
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
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    .padding(.bottom, bottomInset)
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

    private func dayBar(_ month: PostsMonth) -> some View {
        HStack(spacing: 0) {
            Button { showingDay = false } label: {
                Image(systemName: "chevron.backward")
                    .font(.body.weight(.semibold))
                    .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Back")
            .accessibilityIdentifier("calendarBackToMonth")
            Text(month.title()).font(.headline)
            Spacer()
        }
        .padding(.horizontal, Post0Design.pagePadding)
    }

    private func weekList(_ week: PostsWeek, agenda: [Date: [PublicationRow]]) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 22) {
                ForEach(week.days, id: \.self) { date in
                    let posts = agenda[calendar.startOfDay(for: date)] ?? []
                    let today = calendar.isDateInToday(date)
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 8) {
                            Text(date, format: .dateTime.weekday(.wide).month(.abbreviated).day())
                                .font(.headline)
                            if today {
                                Text("Today")
                                    .font(.caption.bold())
                                    .foregroundStyle(Post0Design.actionText)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 2)
                                    .background(Post0Design.actionFill, in: Capsule())
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityAddTraits(.isHeader)
                        if posts.isEmpty {
                            Text("No posts")
                                .font(.subheadline)
                                .foregroundStyle(Post0Design.muted)
                        } else {
                            PublicationCards(rows: posts, onManage: onManage)
                        }
                    }
                    .accessibilityIdentifier("calendarWeekDay.\(calendar.component(.day, from: date))")
                }
            }
            .frame(maxWidth: 520, alignment: .leading)
            .frame(maxWidth: .infinity)
            .padding(Post0Design.pagePadding)
        }
        .contentMargins(.bottom, bottomInset, for: .scrollContent)
        .simultaneousGesture(DragGesture(minimumDistance: 30).onEnded { drag in
            let x = drag.translation.width
            guard abs(x) > 80, abs(x) > abs(drag.translation.height) * 2 else { return }
            selection = calendar.date(byAdding: .weekOfYear, value: x < 0 ? 1 : -1, to: week.start) ?? selection
        })
        .accessibilityIdentifier("publicationWeek")
    }

    private func header(_ month: PostsMonth, week: PostsWeek) -> some View {
        let large = typeSize.isAccessibilitySize
        let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 0))
        return layout {
            Button { showsMonths.toggle() } label: {
                HStack(spacing: 6) {
                    Text(showsWeek ? week.title() : month.title()).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                    Image(systemName: showsMonths ? "chevron.up" : "chevron.down")
                        .font(.caption.bold()).accessibilityHidden(true)
                }
                .frame(minHeight: 44)
            }
            .accessibilityHint(showsMonths ? "Hide month picker" : "Show month picker")
            .accessibilityIdentifier("calendarMonth")
            if !large { Spacer() }
            HStack(spacing: 0) {
                Menu {
                    Toggle("Profile photo", isOn: Binding(get: { showsPhoto }, set: { photoChoice = $0 ? "on" : "off" }))
                    Toggle("Media", isOn: $showsMedia)
                    Toggle("Group cross-posts", isOn: $groupsCrossPosts)
                } label: {
                    headerIcon("slider.horizontal.3")
                }
                .accessibilityLabel("View options")
                .accessibilityIdentifier("calendarViewOptions")
                Button("Today") {
                    selection = .now
                    todayTap += 1
                }
                .font(.subheadline.weight(.semibold))
                .fixedSize()
                .frame(minWidth: 52, minHeight: 44)
                .accessibilityIdentifier("calendarTodayButton")
                if large { Spacer() }
                Button {
                    selection = showsWeek
                        ? calendar.date(byAdding: .weekOfYear, value: -1, to: week.start) ?? selection
                        : calendar.date(byAdding: .month, value: -1, to: month.interval.start) ?? selection
                } label: {
                    headerIcon("chevron.backward")
                }
                .accessibilityLabel(showsWeek ? "Previous week" : "Previous month")
                .accessibilityIdentifier("previousMonthButton")
                Button {
                    selection = showsWeek
                        ? calendar.date(byAdding: .weekOfYear, value: 1, to: week.start) ?? selection
                        : month.interval.end
                } label: {
                    headerIcon("chevron.forward")
                }
                .accessibilityLabel(showsWeek ? "Next week" : "Next month")
                .accessibilityIdentifier("nextMonthButton")
            }
        }
        .buttonStyle(.plain)
    }

    private func headerIcon(_ name: String) -> some View {
        Image(systemName: name)
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget)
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
                        Text(String(y))
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Post0Design.muted)
                            .padding(.leading, 8)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(1...12, id: \.self) { m in
                            if let date = calendar.date(from: DateComponents(year: y, month: m, day: 1)) {
                                let selected = date == start
                                Button { selection = date } label: {
                                    Text(names[m - 1])
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(selected ? Post0Design.actionText : Post0Design.ink)
                                        .padding(.horizontal, 14)
                                        .frame(minWidth: 56, minHeight: 32)
                                        .background(selected ? Post0Design.actionFill : Post0Design.card, in: Capsule())
                                        .overlay(Capsule().strokeBorder(selected ? .clear : Post0Design.border))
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
            }
            .contentMargins(.horizontal, Post0Design.pagePadding, for: .scrollContent)
            .scrollIndicators(.hidden)
            .frame(height: 44)
            .mask {
                HStack(spacing: 0) {
                    LinearGradient(colors: [.clear, .black], startPoint: .leading, endPoint: .trailing)
                        .frame(width: Post0Design.scrollFade)
                    Color.black
                    LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
                        .frame(width: Post0Design.scrollFade)
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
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
            VStack(spacing: 1) {
                Text("\(number)")
                    .font(.subheadline.weight(today ? .bold : .medium))
                    .foregroundStyle(today ? Post0Design.actionText : inMonth ? Post0Design.ink : Post0Design.muted)
                    .frame(minWidth: 25, minHeight: 25)
                    .background(today ? Post0Design.actionFill : Color.clear, in: Circle())
                ForEach(items.prefix(visible), id: \.first?.id) { item in
                    CalendarItem(posts: item, photo: showsPhoto, media: showsMedia)
                }
                if items.count > visible {
                    Text("+\(items.count - visible)")
                        .font(.caption2.bold())
                        .foregroundStyle(Post0Design.muted)
                }
            }
            .padding(.horizontal, 3)
            .padding(.top, 2)
            .opacity(inMonth ? 1 : 0.55)
            .frame(maxWidth: .infinity, alignment: .top)
            .frame(height: height, alignment: .top)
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
/// with the account's face on it; a post without media shows the face, or a dot per platform when faces
/// are off. Platform marks are left to the agenda, which is large enough for them. A count marks how
/// many channels it goes to.
private struct CalendarItem: View {
    let posts: [PublicationRow]
    let photo: Bool
    let media: Bool

    var body: some View {
        let lead = posts[0]
        let thumbnail = PostThumbnail(row: lead, tile: true)
        Group {
            if media && (thumbnail.url != nil || thumbnail.fallback != nil || thumbnail.count > 0) {
                thumbnail
                    .overlay(alignment: .bottomTrailing) {
                        if photo { face(lead.channel, size: 14).overlay(Circle().stroke(Post0Design.card, lineWidth: 1)).padding(2) }
                    }
            } else {
                Group {
                    if photo {
                        face(lead.channel, size: 22)
                    } else {
                        platformDots
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(lead.channel.platform.dotColor.opacity(0.12), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            }
        }
        .frame(maxHeight: 32)
        .overlay(alignment: .topTrailing) {
            if posts.count > 1 {
                Text("\(posts.count)")
                    .font(.caption2.weight(.bold).monospacedDigit())
                    .foregroundStyle(Post0Design.actionText)
                    .padding(.horizontal, 3)
                    .frame(minWidth: 14, minHeight: 14)
                    .background(Post0Design.actionFill, in: Capsule())
                    .overlay(Capsule().stroke(Post0Design.card, lineWidth: 1))
                    .offset(x: 3, y: -3)
            }
        }
        .accessibilityHidden(true)
    }

    private var platformDots: some View {
        HStack(spacing: 3) {
            ForEach(Array(PostsMonth.platforms(in: posts).prefix(3).enumerated()), id: \.offset) { _, platform in
                Circle().fill(platform.dotColor).frame(width: 6, height: 6)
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
    @Environment(\.dynamicTypeSize) private var typeSize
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
                                        Text(group.name).font(.headline).lineLimit(typeSize.isAccessibilitySize ? nil : 1)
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
            .scrollContentBackground(.hidden)
            .background(Post0Design.canvas)
            .tint(Post0Design.ink)
            .navigationTitle("Channels").navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Create group") { edit(ChannelGroup(id: UUID().uuidString, name: "", ids: [])) }
                        .disabled(model.groupSnapshot == nil)
                }
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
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
        .presentationBackground(Post0Design.canvas)
    }

    private var expansionKey: String { "expandedChannelGroups." + (model.onboardingOwnerScope ?? "") }
    private func storeExpanded() { UserDefaults.standard.set(Array(expanded), forKey: expansionKey) }
    private func edit(_ group: ChannelGroup) { base = model.groupSnapshot; editor = group }

    private func photo(_ account: ConnectedAccount) -> some View {
        AsyncImage(url: account.profileImageURL) { phase in
            if let image = phase.image { image.resizable().scaledToFill() }
            else { Text(String(account.displayName.prefix(1))).font(.headline) }
        }.frame(width: 40, height: 40).background(Post0Design.quietFill).clipShape(Circle())
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private func row(_ account: ConnectedAccount, source: String? = nil) -> some View {
        let index = model.accounts.firstIndex(where: { $0.id == account.id }) ?? -1
        let large = typeSize.isAccessibilitySize
        let layout = large ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
        return HStack(spacing: 4) {
            Button {
                model.channelFilter = ChannelGroup(id: "account:" + account.id.rawValue, name: account.displayName, ids: [account.id.rawValue])
                dismiss()
            } label: {
                layout {
                    photo(account)
                    VStack(alignment: .leading) {
                        Text(account.displayName).font(.headline).lineLimit(large ? nil : 1)
                        if let handle = account.handle, !handle.isEmpty {
                            Text(handle.hasPrefix("@") ? handle : "@" + handle).font(.subheadline).foregroundStyle(.secondary)
                                .lineLimit(large ? nil : 1)
                        }
                        if account.availability != .ready { Text("Needs attention").font(.caption) }
                    }
                    if !large { Spacer() }
                    if refreshing == account.id { ProgressView() }
                    ChannelIcon(asset: account.provider.badgeAssetName, size: 29)
                        .accessibilityLabel(account.provider.displayName)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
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
            .scrollContentBackground(.hidden)
            .background(Post0Design.canvas)
            .navigationTitle(existing ? "Edit group" : "Create group").navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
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
        }
        .tint(Post0Design.ink)
        .presentationBackground(Post0Design.canvas)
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
