import AuthenticationServices
import SwiftUI

enum Post0Design {
    static let ink = Color(red: 0.14, green: 0.17, blue: 0.18)
    /// Errors and destructive actions only.
    static let accent = Color(red: 0.82, green: 0.20, blue: 0.24)
    /// #fbf9f5, the web's warm canvas.
    static let canvas = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0.08, green: 0.10, blue: 0.11, alpha: 1)
            : UIColor(red: 0.984, green: 0.976, blue: 0.961, alpha: 1)
    })
    static let card = Color(uiColor: .secondarySystemGroupedBackground)
    /// #e4e1d9 hairline.
    static let border = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor.separator
            : UIColor(red: 0.894, green: 0.882, blue: 0.851, alpha: 1)
    })
    /// #f2efe9 quiet fill for chips and placeholders.
    static let fill = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor.tertiarySystemFill
            : UIColor(red: 0.949, green: 0.937, blue: 0.914, alpha: 1)
    })
    static let cardRadius: CGFloat = 12
    /// Platform logos never render smaller, so YouTube stays at least 20pt tall.
    static let platformBadgeSize: CGFloat = 20
    /// Square platform tiles in rows share this minimum.
    static let platformTileSize: CGFloat = 29
    static let actionFill = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .white : UIColor(red: 0.14, green: 0.17, blue: 0.18, alpha: 1)
    })
    static let actionText = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .black : .white
    })
}

/// The one primary action on a screen: a black capsule, like the web.
struct Post0PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(Post0Design.actionText)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Post0Design.actionFill, in: Capsule())
            .opacity(isEnabled ? (configuration.isPressed ? 0.8 : 1) : 0.35)
            .contentShape(Capsule())
    }
}

/// A compact capsule for a screen's main action in the top bar, like the
/// web's "New post" pill in the page header.
struct Post0ToolbarButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Post0Design.actionText)
            .padding(.horizontal, 14)
            .frame(minHeight: 34)
            .background(Post0Design.actionFill, in: Capsule())
            .opacity(isEnabled ? (configuration.isPressed ? 0.8 : 1) : 0.35)
            .contentShape(Capsule())
    }
}

/// Tab screens keep a compact top bar: the title at the top left and the
/// main action, if any, at the top right (the same header as Piiman).
private struct TabHeaderModifier<Action: View>: ViewModifier {
    let title: String
    let action: Action?

    func body(content: Content) -> some View {
        content
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if #available(iOS 26.0, *) {
                    ToolbarItem(placement: .topBarLeading) { titleText }
                        .sharedBackgroundVisibility(.hidden)
                } else {
                    ToolbarItem(placement: .topBarLeading) { titleText }
                }
                if let action {
                    if #available(iOS 26.0, *) {
                        ToolbarItem(placement: .topBarTrailing) { action }
                            .sharedBackgroundVisibility(.hidden)
                    } else {
                        ToolbarItem(placement: .topBarTrailing) { action }
                    }
                }
            }
    }

    private var titleText: some View {
        Text(title)
            .font(.system(size: 22, weight: .bold, design: .rounded))
            .fixedSize(horizontal: true, vertical: false)
            .accessibilityAddTraits(.isHeader)
    }
}

extension View {
    func tabHeader(_ title: String) -> some View {
        modifier(TabHeaderModifier<EmptyView>(title: title, action: nil))
    }

    func tabHeader(_ title: String, @ViewBuilder action: () -> some View) -> some View {
        modifier(TabHeaderModifier(title: title, action: action()))
    }
}

struct SeagullMascot: View {
    @Environment(\.colorScheme) private var colorScheme
    enum Pose: Equatable { case flying, cheering, standing }
    let pose: Pose
    let size: CGFloat

    var body: some View {
        let tile: (column: CGFloat, row: CGFloat) = switch pose {
        case .flying: (1, 0)
        case .cheering: (1, 1)
        case .standing: (0, 2)
        }
        Image("SeagullPoses")
            .resizable()
            .interpolation(.high)
            .frame(width: size * 3, height: size * 3)
            .offset(x: (1 - tile.column) * size - (pose == .cheering ? size * 0.03 : 0), y: (1 - tile.row) * size)
            .frame(width: size * (pose == .cheering ? 0.90 : 0.84), height: size * 0.92)
            .clipped()
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .frame(width: size, height: size)
            .blendMode(colorScheme == .dark ? .normal : .multiply)
            .accessibilityHidden(true)
    }
}

private enum AuthenticatedRoute: Hashable {
    case composer
}

/// The signed-in tabs. Same names and order as the web's phone tab bar
/// (Calendar, Analytics, Media, Channels, Account), minus the two screens
/// the app doesn't have yet.
private enum AppTab: Hashable {
    case calendar, channels, account
}

struct Post0RootView: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.colorScheme) private var colorScheme
    @ObservedObject var model: AppModel
    let fixtureMode: Bool
    let fixtureAuthenticated: Bool
    @State private var showsSettings = false
    @State private var authenticatedPath: [AuthenticatedRoute] = []
    @State private var selectedTab = AppTab.calendar

    var body: some View {
        Group {
            if fixtureAuthenticated {
                authenticated
            } else if fixtureMode {
                signedOut(disabled: true)
            } else {
                switch model.session.state {
                case .restoring:
                    ProgressView("Restoring Post0")
                case .signedOut:
                    signedOut(disabled: model.isLoading)
                case .expired:
                    signedOut(disabled: false, message: "Your session expired. Sign in again to continue.")
                case .authenticated:
                    authenticated
                }
            }
        }
        .task {
            if !fixtureMode && !fixtureAuthenticated { await model.start() }
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active, !fixtureMode, !fixtureAuthenticated else { return }
            Task { await model.refreshPublicationStatuses() }
        }
        .onOpenURL { url in
            Task { await model.handleOpenURL(url) }
        }
        .sheet(isPresented: providerSheetBinding) {
            providerSheet
        }
        .sheet(isPresented: $showsSettings) {
            SettingsView(
                configuration: model.session.configuration,
                presentation: .sheet,
                onSignOut: {}
            )
        }
        .alert("Post0", isPresented: errorBinding) {
            Button("OK", role: .cancel) { model.errorMessage = nil }
        } message: {
            Text(model.errorMessage ?? "Something went wrong.")
        }
    }

    private func signedOut(disabled: Bool, message: String? = nil) -> some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("POST0")
                        .font(.system(size: 14, weight: .heavy, design: .rounded))
                        .tracking(3)
                        .foregroundStyle(.primary)
                        .padding(.top, 24)

                    SeagullMascot(pose: .standing, size: 235)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 26)
                        .padding(.bottom, 25)

                    Text("A simpler way to share")
                        .font(.system(size: 37, weight: .bold, design: .rounded))
                        .tracking(-1.5)
                        .fixedSize(horizontal: false, vertical: true)
                        .foregroundStyle(.primary)
                    Text("Publish your video")
                        .font(.title3.weight(.semibold))
                        .padding(.top, 10)
                        .accessibilityIdentifier(fixtureMode ? "fixtureSignedOutTitle" : "signedOutTitle")
                    Text(message ?? "One video, every channel. Bring your ideas to Instagram, TikTok, and YouTube from one calm place.")
                        .font(.body)
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 9)
                        .padding(.bottom, 28)

                    VStack(spacing: 12) {
                    SignInWithAppleButton(.continue) { request in
                        model.prepareAppleRequest(request)
                    } onCompletion: { result in
                        Task { await model.completeAppleSignIn(result) }
                    }
                    .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
                    .frame(height: 50)
                    .accessibilityIdentifier("appleSignInButton")
                    .disabled(disabled)

                    GoogleSignInControl {
                        Task { await model.continueWithGoogle() }
                    }
                    .frame(height: 50)
                    .opacity(disabled ? 0.55 : 1)
                    .accessibilityIdentifier("googleSignInButton")
                    .disabled(disabled)

                    EmailSignInControl { model.beginSignIn() }
                        .frame(height: 50)
                        .accessibilityIdentifier("emailSignInButton")
                        .disabled(disabled)
                    }
                    .frame(maxWidth: .infinity)
                    if fixtureMode {
                        Text("Sign-in is disabled in the test fixture.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .padding(.top, 16)
                    }
                }
                .frame(maxWidth: 420)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, 28)
                .padding(.bottom, 32)
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { settingsToolbarItem }
        }
    }

    private var authenticated: some View {
        TabView(selection: $selectedTab) {
            calendarTab
                .tabItem { Label("Calendar", systemImage: "calendar") }
                .tag(AppTab.calendar)

            NavigationStack {
                ChannelsView(
                    accounts: model.accounts,
                    onConnect: model.beginAccountConnection,
                    onRefresh: {
                        guard !fixtureMode && !fixtureAuthenticated else { return }
                        await model.refreshChannels()
                    }
                )
                .tabHeader("Channels") {
                    Button(action: model.beginAccountConnection) {
                        Label("Add", systemImage: "plus")
                    }
                    .buttonStyle(Post0ToolbarButtonStyle())
                    .accessibilityLabel("Add a channel")
                    .accessibilityIdentifier("connectAccountButton")
                }
            }
            .tabItem { Label("Channels", systemImage: "person.2") }
            .tag(AppTab.channels)

            SettingsView(
                configuration: model.session.configuration,
                presentation: .accountTab,
                user: model.signedInUser,
                onSignOut: {
                    await model.signOut()
                    authenticatedPath.removeAll()
                    selectedTab = .calendar
                }
            )
            .tabItem { Label("Account", systemImage: "person.crop.circle") }
            .tag(AppTab.account)
        }
        .tint(Color.primary)
    }

    private var calendarTab: some View {
        NavigationStack(path: $authenticatedPath) {
            PublicationHistoryView(
                state: model.history,
                onRefresh: { await model.refreshHistory() }
            )
            .tabHeader("Calendar") {
                Button { authenticatedPath.append(.composer) } label: {
                    Label("New post", systemImage: "plus")
                }
                .buttonStyle(Post0ToolbarButtonStyle())
                .disabled(model.composer == nil)
                .accessibilityHint(model.composer != nil ? "Opens the post composer" : "Channels are still loading")
                .accessibilityIdentifier("newPostButton")
            }
            .navigationDestination(for: AuthenticatedRoute.self) { route in
                switch route {
                case .composer:
                    if let composer = model.composer {
                        ComposerView(
                            model: composer,
                            onVideoSelected: { try await model.importVideo($0) },
                            onTikTokCapabilities: { try await model.tiktokCapabilities(for: $0) },
                            onPinterestBoards: { try await model.pinterestBoards(for: $0) },
                            onPublish: { draft, update in try await model.publish(draft, update: update) },
                            onStartNewPost: { await model.startNewPost() },
                            onAddChannel: model.beginAccountConnection
                        )
                        .navigationTitle("New post")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar(.hidden, for: .tabBar)
                        .onDisappear {
                            guard !fixtureMode && !fixtureAuthenticated else { return }
                            Task { await model.refreshHistory() }
                        }
                    } else {
                        ProgressView("Loading channels")
                    }
                }
            }
        }
    }

    private var settingsToolbarItem: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button {
                showsSettings = true
            } label: {
                Label("Settings", systemImage: "gearshape")
            }
            .accessibilityIdentifier("settingsButton")
        }
    }

    @ViewBuilder
    private var providerSheet: some View {
        NavigationStack {
            if let page = try? model.providerPage(), let flow = model.providerFlow {
                ProviderWebView(
                    page: page,
                    flow: flow,
                    router: ProviderWebRouter(configuration: model.session.configuration),
                    webViewConfiguration: model.session.makeWebViewConfiguration(),
                    controller: model.providerController,
                    onOpenExternal: { url in Task { await model.openExternalAuthorization(url) } },
                    onOutcome: { outcome in Task { await model.handleProviderOutcome(outcome) } }
                )
                .ignoresSafeArea(edges: .bottom)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { model.providerController.cancel() }
                    }
                    if flow == .signIn {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Continue") { Task { await model.finishWebSignIn() } }
                        }
                    }
                }
            } else {
                ContentUnavailableView("Unable to open Post0", systemImage: "exclamationmark.triangle")
            }
        }
    }

    private var providerSheetBinding: Binding<Bool> {
        Binding(
            get: { model.providerFlow != nil },
            set: { if !$0 { model.providerController.cancel(); model.providerFlow = nil } }
        )
    }

    private var errorBinding: Binding<Bool> {
        Binding(
            get: { model.errorMessage != nil },
            set: { if !$0 { model.errorMessage = nil } }
        )
    }
}

private struct PublicationHistoryView: View {
    let state: PublicationHistoryState
    let onRefresh: () async -> Void

    var body: some View {
        List {
            if case .loading(previous: .none) = state {
                loadingRow
            } else if case .idle = state {
                loadingRow
            } else if case .failed(previous: .none) = state {
                initialFailure
            } else if let snapshot = state.snapshot {
                if case .loading = state {
                    statusNotice("Refreshing history", systemImage: "arrow.clockwise")
                }
                if case .failed = state {
                    retryNotice("Couldn’t refresh history")
                }
                if snapshot.omittedInvalidRowCount > 0 {
                    retryNotice("Some publications couldn’t be displayed")
                }
                if snapshot.rows.isEmpty {
                    emptyHistory
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 8, leading: 22, bottom: 8, trailing: 22))
                    .accessibilityIdentifier("publicationHistoryEmpty")
                } else {
                    ForEach(snapshot.rows) { row in
                        PublicationHistoryRow(row: row)
                            .listRowSeparator(.hidden)
                            .listRowBackground(Color.clear)
                            .listRowInsets(EdgeInsets(top: 7, leading: 22, bottom: 7, trailing: 22))
                    }
                }
                rangeFooter(snapshot)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Post0Design.canvas.ignoresSafeArea())
        .refreshable { await onRefresh() }
        .accessibilityIdentifier("publicationHistory")
    }

    private var emptyHistory: some View {
        VStack(spacing: 12) {
            SeagullMascot(pose: .cheering, size: 180)
            Text("No posts in this date range")
                .font(.title3.weight(.bold))
            Text("New publications from this organization will appear here.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
        .overlay(RoundedRectangle(cornerRadius: Post0Design.cardRadius).stroke(Post0Design.border))
    }

    private var loadingRow: some View {
        VStack(spacing: 14) {
            ProgressView().controlSize(.large)
            Text("Gathering your posts")
                .font(.headline)
            Text("Your publication history will be here in a moment.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, minHeight: 210, alignment: .center)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
        .overlay(RoundedRectangle(cornerRadius: Post0Design.cardRadius).stroke(Post0Design.border))
        .listRowSeparator(.hidden)
        .listRowBackground(Color.clear)
        .accessibilityIdentifier("publicationHistoryLoading")
    }

    private var initialFailure: some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.exclamationmark")
                .font(.system(size: 34))
                .foregroundStyle(.secondary)
            Text("Couldn’t load your posts")
                .font(.title3.weight(.bold))
            Text("Check your connection and try again.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Button("Try again") { Task { await onRefresh() } }
                .buttonStyle(Post0PrimaryButtonStyle())
                .frame(maxWidth: 220)
                .accessibilityIdentifier("publicationHistoryRetry")
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
        .overlay(RoundedRectangle(cornerRadius: Post0Design.cardRadius).stroke(Post0Design.border))
        .listRowSeparator(.hidden)
        .listRowBackground(Color.clear)
        .accessibilityIdentifier("publicationHistoryFailure")
    }

    private func statusNotice(_ text: String, systemImage: String) -> some View {
        Label(text, systemImage: systemImage)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .listRowSeparator(.hidden)
    }

    private func retryNotice(_ text: String) -> some View {
        HStack(spacing: 12) {
            Label(text, systemImage: "exclamationmark.circle")
                .font(.footnote)
                .foregroundStyle(.secondary)
            Spacer()
            Button("Retry") { Task { await onRefresh() } }
                .font(.footnote.weight(.medium))
        }
        .listRowSeparator(.hidden)
    }

    private func rangeFooter(_ snapshot: PublicationSnapshot) -> some View {
        Text("Organization publications · \(snapshot.window.start.formatted(date: .abbreviated, time: .omitted))–\(snapshot.window.end.formatted(date: .abbreviated, time: .omitted)). Drafts excluded. Updated \(snapshot.observedAt.formatted(date: .omitted, time: .shortened)).")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .padding(.vertical, 8)
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}

private struct PublicationHistoryRow: View {
    let row: PublicationRow

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            channelImage
            VStack(alignment: .leading, spacing: 7) {
                Text(verbatim: row.preview)
                    .font(.body.weight(.medium))
                    .lineLimit(2)
                Text(verbatim: "\(row.channel.name) · \(platformName)")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Label(statusLabel, systemImage: statusSymbol)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(statusColor)
                Text(dateLabel)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if let guidance {
                    Text(verbatim: guidance)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
        .overlay(RoundedRectangle(cornerRadius: Post0Design.cardRadius).stroke(Post0Design.border))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(row.preview), \(row.channel.name), \(platformName), \(statusLabel), \(dateLabel)\(guidance.map { ", \($0)" } ?? "")")
        .accessibilityIdentifier("publicationRow.\(row.id.rawValue)")
    }

    private var channelImage: some View {
        ZStack(alignment: .bottomTrailing) {
            AsyncImage(url: row.channel.picture) { phase in
                if case .success(let image) = phase {
                    image.resizable().scaledToFill()
                } else {
                    Image(systemName: "person.crop.square.fill")
                        .resizable()
                        .symbolRenderingMode(.hierarchical)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(width: 44, height: 44)
            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

            switch row.channel.platform {
            case .supported(let provider):
                Image(provider.badgeAssetName)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 18, height: 18)
                    .clipShape(RoundedRectangle(cornerRadius: 4.5, style: .continuous))
            case .other:
                Image(systemName: "circle.grid.2x2.fill")
                    .font(.system(size: 16))
                    .foregroundStyle(.primary, .background)
            }
        }
        .frame(width: 48, height: 48, alignment: .topLeading)
        .accessibilityHidden(true)
    }

    private var platformName: String {
        switch row.channel.platform {
        case .supported(let provider): provider.displayName
        case .other(let label): label
        }
    }

    private var statusLabel: String {
        switch row.status {
        case .pending: "Scheduled"
        case .processing: "Processing"
        case .published: "Published"
        case .failed: "Failed"
        case .unknown(.recurringProjection): "Recurring"
        case .unknown(.unrecognizedState): "Unknown"
        }
    }

    private var statusSymbol: String {
        switch row.status {
        case .pending: "calendar.badge.clock"
        case .processing: "clock.arrow.circlepath"
        case .published: "checkmark.circle.fill"
        case .failed: "exclamationmark.circle.fill"
        case .unknown: "questionmark.circle"
        }
    }

    private var statusColor: Color {
        switch row.status {
        case .pending: Color(red: 0.24, green: 0.39, blue: 0.67)
        case .processing: Color(red: 0.67, green: 0.39, blue: 0.12)
        case .published: Color(red: 0.13, green: 0.48, blue: 0.33)
        case .failed: Post0Design.accent
        case .unknown: .secondary
        }
    }

    private var dateLabel: String {
        let prefix: String
        switch row.status {
        case .pending: prefix = "Scheduled for"
        default: prefix = "Publish time"
        }
        return "\(prefix) \(row.publishTime.formatted(date: .abbreviated, time: .shortened))"
    }

    private var guidance: String? {
        switch row.status {
        case .processing:
            return "Queued. Post0 will update this when the platform confirms."
        case .failed:
            if case .supported(let provider) = row.channel.platform,
               let code = row.failureCode.flatMap(ProviderFailureCode.init(rawValue:)),
               case .failed(_, let reason, _) = code.failure(for: provider, postID: row.id) {
                return reason
            }
            return "Review this post in Post0 before trying again."
        case .unknown(.unrecognizedState):
            return "Refresh or review this post in Post0 before trying again."
        case .unknown(.recurringProjection):
            return "This occurrence is projected from a recurring post."
        default:
            return nil
        }
    }
}

extension Provider {
    var badgeAssetName: String {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube: "PlatformYouTube"
        case .facebook: "PlatformFacebook"
        case .threads: "PlatformThreads"
        case .linkedin: "PlatformLinkedIn"
        case .x: "PlatformX"
        case .pinterest: "PlatformPinterest"
        }
    }
}
