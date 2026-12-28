import AuthenticationServices
import SwiftUI
import StoreKit

struct SettingsProfile: Equatable {
    struct Identity: Decodable, Equatable, Identifiable {
        let id: String
        let name: String?
        var email: String?
        var orgId: String?
        var post0Guest: Bool?
        var channelCount: Int?
        var role: String?

        var title: String {
            let trimmed = name?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return trimmed.isEmpty ? SettingsProfile.fallback.workspace : trimmed
        }
    }

    let name: String
    var workspace: String
    var email: String?
    var choices: [Identity] = []
    var activeID: String?
    var role: String?
    var isOwner: Bool { role == "SUPERADMIN" }
    var roleTitle: String {
        switch role {
        case "SUPERADMIN": "Owner"
        case "ADMIN": "Admin"
        case "USER": "Member"
        default: "Unavailable"
        }
    }

    static func validName(_ name: String) -> Bool {
        !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
        name.utf16.count <= 80 && !name.unicodeScalars.contains { $0.value < 32 || $0.value == 127 }
    }

    @MainActor
    func rename(_ name: String, session: Post0Session, scope: String) async throws {
        guard isOwner, Self.validName(name), let identity = session.state.billingIdentity(for: scope),
              try await PublishingClient(session: session).identityScope() == scope else {
            throw SessionError.staleSession
        }
        var request = URLRequest(url: session.configuration.apiURL(path: "user/workspace-name"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["orgId": identity.workspaceID, "name": name])
        let (data, response) = try await session.send(request)
        guard (200...299).contains(response.statusCode),
              let updated = try? JSONDecoder().decode(Identity.self, from: data),
              updated.id == identity.workspaceID, updated.name == name else { throw SessionError.invalidResponse }
    }

    func displayName(_ workspace: Identity) -> String {
        guard choices.contains(where: { $0.id != workspace.id && $0.title == workspace.title })
        else { return workspace.title }
        return "\(workspace.title) · \(workspace.id.suffix(6))"
    }

    var activeName: String {
        choices.first(where: { $0.id == activeID }).map(displayName) ?? workspace
    }

    static let preview = SettingsProfile(name: "Shane", workspace: "My workspace", email: "shane.creator@example.com", choices: [
        Identity(id: "personal", name: "My workspace", channelCount: 3),
        Identity(id: "company", name: "Shane Company (Dev)", channelCount: 7)
    ], activeID: "personal", role: "SUPERADMIN")
    static let fallback = SettingsProfile(name: "Your account", workspace: "Post0 workspace")

    static func matching(ownerScope: String, person: Identity, organizations: [Identity]) throws -> SettingsProfile {
        guard person.post0Guest != true,
              let active = organizations.first(where: { "\(person.id)|\($0.id)" == ownerScope }),
              person.orgId == nil || person.orgId == active.id else {
            throw SessionError.staleSession
        }
        let name = person.name?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        var profile = SettingsProfile(name: name.isEmpty ? fallback.name : name, workspace: active.title)
        profile.role = person.role
        if let email = person.email?.trimmingCharacters(in: .whitespacesAndNewlines), !email.isEmpty {
            profile.email = email
        }
        if organizations.count > 1 {
            profile.choices = organizations
            profile.activeID = active.id
        }
        return profile
    }

    @MainActor
    static func load(session: Post0Session, ownerScope: String) async throws -> SettingsProfile {
        func fetch<T: Decodable>(_ path: String, as type: T.Type) async throws -> T {
            let request = URLRequest(url: session.configuration.apiURL(path: path),
                                     cachePolicy: .reloadIgnoringLocalCacheData)
            let (data, response) = try await session.send(request)
            guard response.statusCode == 200 else { throw SessionError.invalidResponse }
            return try JSONDecoder().decode(type, from: data)
        }
        let person = try await fetch("user/self", as: Identity.self)
        let organizations = try await fetch("user/organizations", as: [Identity].self)
        try Task.checkCancellation()
        return try matching(ownerScope: ownerScope, person: person, organizations: organizations)
    }
}

struct SettingsView: View {
    private enum Action {
        case replay
        case connect(Provider)
        case plans
    }

    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var isSigningOut = false
    @State private var confirmSignOut = false
    @State private var nextAction: Action?
    @State private var profile: SettingsProfile?
    @State private var choosingChannel = false
    @State private var pendingProvider: Provider?
    @State private var choosingWorkspace = false
    @State private var workspaceDraft = ""
    @State private var savingName = false
    @State private var saveError = false
    @State private var renaming = false
    private var current: SettingsProfile { profile ?? (fixture ? .preview : .fallback) }
    @State private var switching = false
    @State private var actions: Post0Session.WorkspaceActions?
    @State private var actionFailed = false
    @State private var pendingChange: Post0Session.WorkspaceChange?
    @State private var actionError: String?
    @State private var profileFailed = false
    @State private var profileRetry = 0
    @State private var managing: Provider?
    @State private var removing: ConnectedAccount?
    @State private var showingAppleDeletion = false
    @State private var manualRevocation = false
    @State private var channelError = false
    @State private var deletionInfo: Post0Session.DeletionInfo?
    @State private var deleteFailed = false
    @State private var deleting = false
    @State private var switchFailed = false

    /// The Account tab stays on screen, so it has no Done button and acts at once.
    let isTab: Bool
    let session: Post0Session
    let fixture: Bool
    let ownerScope: String?
    let accountState: SessionState
    private var isAuthenticated: Bool { accountState == .authenticated }
    let onSignOut: @MainActor () async -> Void
    let onResetOnboarding: @MainActor () -> Void
    let onSwitchWorkspace: @MainActor (String, String) async throws -> Void
    let onWorkspaceChange: @MainActor (Post0Session.WorkspaceChange, String) async throws -> Void
    let accounts: [ConnectedAccount]
    let onPause: @MainActor (AccountID, Bool, String) async throws -> Void
    let onRemove: @MainActor (AccountID, String) async throws -> Void
    let onDeleted: @MainActor (String, [String]) async -> Void
    let onConnect: @MainActor (Provider) -> Void
    let onShowPro: @MainActor () -> Void
    let plan: WorkspacePlan
    let planDetails: PlanDetails?
    let onRefreshBilling: @MainActor () async -> Void
    @State private var managingApple = false

    private let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "Unavailable"
    private let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "Unavailable"

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if isAuthenticated {
                        if profileFailed {
                            VStack(alignment: .leading, spacing: 12) {
                                Text("Couldn’t load your account").font(.headline)
                                Button("Try again") { profileRetry += 1 }.buttonStyle(Post0SecondaryButtonStyle())
                            }
                        } else if fixture || profile != nil {
                            profileHeader
                        } else {
                            ProgressView("Loading workspace")
                        }
                        if accounts.isEmpty, profile?.choices.isEmpty == false {
                            Text("Missing channels? Open General to switch workspaces.")
                                .font(.subheadline)
                                .foregroundStyle(Post0Design.muted)
                        }
                    } else {
                        HStack(spacing: 12) {
                            Post0Logo(size: 74)
                            Text("Post0").font(.largeTitle.bold()).tracking(-1)
                        }
                    }
                    VStack(spacing: 0) {
                        if isAuthenticated && (fixture || profile != nil) {
                            NavigationLink { workspacePage } label: {
                                row("General", icon: "gearshape", indicator: "chevron.right")
                            }
                            .accessibilityIdentifier("settingsWorkspace")
                            Divider()
                            subscription
                            Divider()
                        }
                        Button { finish(.replay) } label: {
                            row("Replay the walkthrough", icon: "play.circle", indicator: "chevron.right")
                        }
                        .accessibilityIdentifier("resetOnboardingButton")
                    }
                    .settingsCard()
                    if isAuthenticated && (fixture || profile != nil) { connections }
                    if accountState == .guest, !accounts.isEmpty { channels }
                    help
                    if isAuthenticated || accountState == .guest {
                        VStack(spacing: 0) {
                            if isAuthenticated { signOutButton }
                            if isAuthenticated && profileFailed { Divider() }
                            if !isAuthenticated || profileFailed { deleteButton }
                        }
                        .settingsCard()
                    }
                    Text("Post0 \(version) (\(build))")
                        .font(.footnote)
                        .foregroundStyle(Post0Design.muted)
                        .frame(maxWidth: .infinity)
                        .accessibilityIdentifier("appVersionSection")
                }
                .frame(maxWidth: 520)
                .padding(Post0Design.pagePadding)
                .frame(maxWidth: .infinity)
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .accessibilityIdentifier("settingsView")
            .navigationTitle(isTab ? "Account" : "Settings")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                if !isTab {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { dismiss() }
                            .accessibilityIdentifier("settingsDoneButton")
                    }
                }
            }
        }
        .tint(Post0Design.ink)
        .foregroundStyle(Post0Design.ink)
        .disabled(isSigningOut || switching || deleting)
        .interactiveDismissDisabled(isSigningOut || switching || deleting)
        .alert("Couldn’t load workspace", isPresented: $switchFailed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Check your connection and try again.")
        }
        .task(id: "\(ownerScope ?? ""):\(profileRetry)") {
            profileFailed = false
            profile = nil
            actions = nil
            pendingChange = nil
            actionFailed = false
            guard isAuthenticated, !fixture else { return }
            guard let ownerScope else { profileFailed = true; return }
            do {
                profile = try await SettingsProfile.load(session: session, ownerScope: ownerScope)
                if profile?.choices.isEmpty == false {
                    do {
                        let available = try await session.workspaceActions(scope: ownerScope)
                        try Task.checkCancellation()
                        actions = available
                    } catch {
                        if !Task.isCancelled { actionFailed = true }
                    }
                }
            } catch {
                if !Task.isCancelled { profileFailed = true }
            }
        }
        .onDisappear {
            if let nextAction { perform(nextAction) }
            nextAction = nil
        }
    }

    private func deletionUnavailable(_ reason: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Label("Delete workspace", systemImage: "trash")
            Text(reason).font(.footnote)
        }
        .foregroundStyle(Post0Design.muted)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 12)
        .accessibilityElement(children: .combine)
    }

    private func workspaceActions(_ current: SettingsProfile, scope: String) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let actions, actions.orgId == current.activeID {
                VStack(spacing: 0) {
                    ForEach(actions.mergeSources) { source in
                        Button {
                            pendingChange = .merge(source)
                        } label: {
                            row("Merge \(current.displayName(source)) into this workspace",
                                icon: "arrow.triangle.merge", indicator: nil)
                        }
                        Divider()
                    }
                    if let reason = actions.deleteBlocked {
                        deletionUnavailable(reason)
                    } else {
                        Button(role: .destructive) { pendingChange = .delete(actions.impact) } label: {
                            row("Delete workspace", icon: "trash", indicator: nil)
                                .foregroundStyle(Post0Design.failure)
                        }
                    }
                }
                .settingsCard()
            } else if actionFailed {
                Button("Retry loading workspace options") { profileRetry += 1 }
                    .buttonStyle(Post0SecondaryButtonStyle())
            }
            if let actionError { Text(actionError).font(.footnote).foregroundStyle(Post0Design.failure) }
        }
        .alert("Confirm workspace change", isPresented: Binding(
            get: { pendingChange != nil }, set: { if !$0 { pendingChange = nil } }
        ), presenting: pendingChange) { change in
            Button("Cancel", role: .cancel) {}
            Button(changeLabel(change), role: .destructive) {
                switching = true
                actionError = nil
                Task {
                    defer { switching = false }
                    do {
                        try await onWorkspaceChange(change, scope)
                        // the tab stays open after a merge, so it reads the workspaces again
                        if isTab { profileRetry += 1 } else { dismiss() }
                    } catch {
                        actionError = (error as? Post0Session.WorkspaceFailure)?.message
                            ?? "Couldn’t confirm the change. Reopen Settings to refresh your workspaces."
                        profileRetry += 1
                    }
                }
            }
        } message: { change in
            switch change {
            case .delete(let impact):
                Text("Delete “\(current.activeName)” and its drafts and media, including drafts on this device? \(impact?.summary ?? "")Your social accounts, published posts and other workspaces will stay intact. This can’t be undone.")
            case .merge(let source):
                Text("Move channels, drafts, uploads and saved links from “\(current.displayName(source))” into “\(current.activeName)”? The guest workspace will be removed. This can’t be undone.")
            }
        }
    }

    private func changeLabel(_ change: Post0Session.WorkspaceChange) -> String {
        switch change {
        case .delete: "Delete workspace"
        case .merge: "Merge workspaces"
        }
    }

    private var profileHeader: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(current.activeName).font(.title2.bold()).tracking(-0.4)
            if let email = current.email {
                Text(verbatim: email).font(.subheadline).foregroundStyle(Post0Design.muted)
                    .lineLimit(1).minimumScaleFactor(0.8).truncationMode(.middle)
                    .privacySensitive()
            }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 6)
    }

    private var renameSheet: some View {
        let name = workspaceDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        let valid = SettingsProfile.validName(name)
        return NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    TextField("Workspace name", text: $workspaceDraft)
                        .padding(.horizontal, 16)
                        .frame(minHeight: Post0Design.actionHeight)
                        .post0Field()
                        .accessibilityIdentifier("workspaceNameField")
                        .onChange(of: workspaceDraft) { _, _ in saveError = false }
                        .disabled(savingName)
                    if !valid {
                        Text("Enter a name with 1 to 80 characters.")
                            .font(.footnote).foregroundStyle(Post0Design.muted)
                    } else if saveError {
                        Text("Couldn’t save the name. Check your connection and try again.")
                            .font(.footnote).foregroundStyle(Post0Design.failure)
                    }
                }
                .padding(Post0Design.pagePadding)
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle("Rename workspace")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { renaming = false }.disabled(savingName)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(savingName ? "Saving…" : "Save") { Task { await saveName(name) } }
                        .disabled(!valid || name == current.workspace || savingName)
                        .accessibilityIdentifier("workspaceSave")
                }
            }
        }
        .interactiveDismissDisabled(savingName)
        .presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.height(200), .large])
        .presentationBackground(Post0Design.canvas)
    }

    private var workspacePage: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Button {
                    workspaceDraft = current.workspace
                    saveError = false
                    renaming = true
                } label: {
                    let layout = typeSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                        : AnyLayout(HStackLayout(spacing: 16))
                    layout {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Workspace name").font(.subheadline).foregroundStyle(Post0Design.muted)
                            Text(current.workspace)
                        }
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        if current.isOwner { Text("Edit").font(.subheadline.weight(.semibold)).underline() }
                    }
                    .padding(.vertical, 12)
                    .frame(minHeight: 60).contentShape(Rectangle())
                }
                .disabled(!current.isOwner)
                .accessibilityIdentifier("renameWorkspace")
                .settingsCard()
                VStack(spacing: 14) {
                    LabeledContent("Your role", value: current.roleTitle)
                    if let email = current.email {
                        Divider()
                        LabeledContent("Email") {
                            Text(verbatim: email)
                                .lineLimit(1).minimumScaleFactor(0.8).truncationMode(.middle)
                                .privacySensitive().textSelection(.enabled)
                        }
                    }
                }
                .labeledContentStyle(StackingLabeledContentStyle())
                .font(.subheadline)
                .padding(16).background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
                if !current.choices.isEmpty {
                    Button { choosingWorkspace = true } label: {
                        row("Switch workspace", icon: "arrow.left.arrow.right", indicator: "chevron.right")
                    }
                    .disabled(savingName)
                    .accessibilityIdentifier("settingsWorkspacePicker")
                    .settingsCard()
                    if let profile, let ownerScope, !fixture {
                        workspaceActions(profile, scope: ownerScope)
                            .disabled(savingName)
                    }
                } else if profile != nil && current.isOwner && !fixture {
                    deletionUnavailable("You can’t delete your only workspace. Join another workspace first.")
                        .settingsCard()
                }
                deleteButton
                    .settingsCard()
            }
            .frame(maxWidth: 520).padding(Post0Design.pagePadding)
        }
        .background(Post0Design.canvas.ignoresSafeArea())
        .navigationTitle("General")
        .navigationBarTitleDisplayMode(.inline)
        .post0NavigationBar()
        .sheet(isPresented: $renaming) { renameSheet }
        .sheet(isPresented: $choosingWorkspace) {
            NavigationStack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(current.choices) { choice in
                            let selected = choice.id == current.activeID
                            Button {
                                choosingWorkspace = false
                                guard !selected, !switching, !fixture, let ownerScope else { return }
                                switching = true
                                Task {
                                    defer { switching = false }
                                    do {
                                        try await onSwitchWorkspace(choice.id, ownerScope)
                                        dismiss()
                                    } catch { switchFailed = true }
                                }
                            } label: {
                                HStack(spacing: 12) {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(current.displayName(choice)).font(.body.weight(.semibold))
                                            .multilineTextAlignment(.leading)
                                        if let count = choice.channelCount ?? (selected ? accounts.count : nil) {
                                            Text(count == 1 ? "1 channel" : "\(count) channels")
                                                .font(.subheadline).foregroundStyle(Post0Design.muted)
                                        }
                                    }
                                    Spacer(minLength: 0)
                                    Image(systemName: "checkmark").opacity(selected ? 1 : 0)
                                        .accessibilityHidden(true)
                                }
                                .frame(minHeight: 44)
                                .padding(.vertical, 12)
                                .contentShape(Rectangle())
                            }
                            .accessibilityAddTraits(selected ? .isSelected : [])
                            .accessibilityIdentifier("workspaceChoice." + choice.id)
                            if choice.id != current.choices.last?.id { Divider() }
                        }
                    }
                    .padding(.horizontal, Post0Design.pagePadding).padding(.vertical, 8)
                }
                .background(Post0Design.canvas.ignoresSafeArea())
                .navigationTitle("Switch workspace")
                .navigationBarTitleDisplayMode(.inline)
                .post0NavigationBar()
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { choosingWorkspace = false }
                    }
                }
            }
            .tint(Post0Design.ink)
            .presentationDragIndicator(.visible)
            .presentationDetents(typeSize.isAccessibilitySize || current.choices.count > 4
                ? [.large] : [.height(96 + CGFloat(current.choices.count) * 72), .large])
            .presentationBackground(Post0Design.canvas)
        }
    }

    private func saveName(_ name: String) async {
        guard !savingName, current.isOwner, SettingsProfile.validName(name) else { return }
        savingName = true
        defer { savingName = false }
        do {
            var updated = current
            if !fixture {
                guard let ownerScope else { throw SessionError.staleSession }
                try await updated.rename(name, session: session, scope: ownerScope)
            }
            updated.workspace = name
            if let i = updated.choices.firstIndex(where: { $0.id == updated.activeID }) {
                updated.choices[i] = .init(id: updated.choices[i].id, name: name, channelCount: updated.choices[i].channelCount)
            }
            profile = updated
            renaming = false
        } catch { saveError = true }
    }

    @State private var showingUsage = false

    private var billingPage: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(current.workspace)
                    .font(.subheadline).foregroundStyle(Post0Design.muted).lineLimit(2)
                proSummary
                    .padding(16)
                    .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
                DisclosureGroup("What’s included in Pro?") {
                    Text("Unlimited videos and channels. Schedule or publish to up to 10 destinations per video.")
                        .font(.subheadline).foregroundStyle(Post0Design.muted)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
                }
                .font(.subheadline.weight(.medium))
                .padding(16)
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
            }
            .frame(maxWidth: 520)
            .padding(Post0Design.pagePadding)
        }
        .background(Post0Design.canvas.ignoresSafeArea())
        .onChange(of: managingApple) { _, presented in
            if !presented { Task { await onRefreshBilling() } }
        }
        .navigationTitle("Billing & plans")
        .navigationBarTitleDisplayMode(.inline)
        .post0NavigationBar()
    }

    private var proSummary: some View {
        let owner = fixture || profile?.isOwner == true
        let complimentary = planDetails?.complimentary == true
        let ending = planDetails?.willRenew == false && planDetails?.expiration != nil
        let trial = planDetails?.trial == true
        let provider = plan == .apple ? "App Store" : "Stripe"
        let header = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout())
        return VStack(alignment: .leading, spacing: 12) {
            header {
                Text("Post0 Pro").font(.headline)
                if !typeSize.isAccessibilitySize { Spacer() }
                Text(complimentary ? "Complimentary" : ending ? "Ending" : trial ? "Trial" : "Active")
                    .font(.caption.weight(.medium))
                    .padding(.horizontal, 9).padding(.vertical, 4)
                    .background(Post0Design.quietFill, in: Capsule())
            }
            VStack(spacing: 6) {
                if !complimentary {
                    LabeledContent("Billing cycle", value: planDetails?.cycle ?? "Check with " + provider)
                        .accessibilityIdentifier("billingCycle")
                    LabeledContent("Billed by", value: provider)
                    if owner, let paid = planDetails?.paid { LabeledContent("Last payment", value: paid) }
                }
                if let date = planDetails?.expiration {
                    LabeledContent(ending ? "Access until" : trial ? "Trial ends" : "Renews",
                                   value: date.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, calendar: Calendar(identifier: .gregorian))))
                }
            }
            .labeledContentStyle(StackingLabeledContentStyle())
            .font(.subheadline)
            if complimentary {
                Text("No recurring payment.").font(.footnote).foregroundStyle(Post0Design.muted)
            } else {
                Divider()
                Text(plan == .apple ? "Manage or cancel with the Apple Account used to subscribe."
                     : "The workspace owner can manage or cancel on the web.")
                    .font(.footnote).foregroundStyle(Post0Design.muted)
                if plan == .apple {
                    Button("Manage subscription") { managingApple = true }
                        .buttonStyle(Post0PrimaryButtonStyle())
                        .manageSubscriptionsSheet(isPresented: $managingApple)
                        .accessibilityIdentifier("settingsManageProButton")
                } else if owner {
                    Link("Manage subscription", destination: session.configuration.frontendBaseURL
                        .appendingPathComponent("settings").appending(queryItems: [URLQueryItem(name: "tab", value: "plan")]))
                        .buttonStyle(Post0PrimaryButtonStyle())
                }
            }
        }
    }

    private var subscription: some View {
        VStack(alignment: .leading, spacing: 0) {
            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0))
                : AnyLayout(HStackLayout(spacing: 12))
            layout {
                switch plan {
                case .stripe, .apple:
                    NavigationLink { billingPage } label: { subscriptionLabel }
                        .accessibilityHint("View billing and manage subscription")
                        .accessibilityIdentifier("settingsBillingButton")
                case .free, .unavailable:
                    Button { finish(.plans) } label: { subscriptionLabel }
                        .accessibilityHint("View Pro plans or restore purchases")
                        .accessibilityIdentifier("settingsProButton")
                }
                if let currentUsage {
                    usageButton(currentUsage)
                }
            }
            if showingUsage, let currentUsage {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Videos this month").font(.caption).foregroundStyle(Post0Design.muted)
                    Text(currentUsage.detail).font(.subheadline.weight(.medium))
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("settingsUsageDetail")
                }
                .padding(.leading, typeSize.isAccessibilitySize ? 0 : 36)
                .padding(.bottom, 12)
            }
        }
        .padding(.vertical, 4)
        .task(id: (ownerScope ?? "") + plan.rawValue) {
            showingUsage = false
            usage = nil
            guard plan == .free, !fixture, let ownerScope else { return }
            let request = URLRequest(url: session.configuration.apiURL(path: "post0/video-batches/usage"),
                                     cachePolicy: .reloadIgnoringLocalCacheData)
            guard let (data, response) = try? await session.send(request), response.statusCode == 200,
                  let result = try? JSONDecoder().decode(VideoUsage.self, from: data),
                  ownerScope.hasSuffix("|" + result.orgId), !Task.isCancelled else { return }
            usage = result
        }
    }

    private struct VideoUsage: Decodable {
        let orgId: String
        let used: Int
        let limit: Int
        let resetsAt: String

        var detail: String {
            let date = try? Date(resetsAt, strategy: .iso8601.time(includingFractionalSeconds: true))
            let reset = date.map { " · Resets " + $0.formatted(date: .abbreviated, time: .shortened) } ?? ""
            return "\(used) of \(limit) videos used" + reset
        }
    }

    @State private var usage: VideoUsage?

    private var currentUsage: VideoUsage? {
        guard plan == .free else { return nil }
        if fixture { return VideoUsage(orgId: "personal", used: 2, limit: 5, resetsAt: "") }
        guard let usage, usage.limit > 0, usage.used >= 0,
              ownerScope?.hasSuffix("|" + usage.orgId) == true else { return nil }
        return usage
    }

    private var subscriptionLabel: some View {
        HStack(spacing: 12) {
            if !typeSize.isAccessibilitySize {
                Image(systemName: "creditcard").frame(width: 24).accessibilityHidden(true)
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) { planTitle }
                    .fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 4) { planTitle }
            }
            Spacer(minLength: 4)
            if currentUsage == nil && !typeSize.isAccessibilitySize {
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold)).foregroundStyle(Post0Design.muted)
                    .accessibilityHidden(true)
            }
        }
        .frame(minHeight: 52)
        .contentShape(Rectangle())
    }

    @ViewBuilder private var planTitle: some View {
        Text(plan == .unavailable ? "Check subscription" : "Billing")
            .font(.body)
        if plan != .unavailable {
            Text(plan.isPro ? "Pro" : "Free")
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 8).padding(.vertical, 3)
                .background(plan.isPro ? Post0Design.success.opacity(0.16) : Post0Design.quietFill, in: Capsule())
        }
    }

    private func usageButton(_ value: VideoUsage) -> some View {
        Button { showingUsage.toggle() } label: {
            HStack(spacing: 6) {
                Text("\(value.used) of \(value.limit) videos").monospacedDigit()
                Image(systemName: showingUsage ? "chevron.up" : "chevron.down")
                    .font(.caption.weight(.semibold))
            }
            .font(.subheadline)
            .foregroundStyle(value.used >= value.limit ? Post0Design.attention : Post0Design.muted)
            .frame(minWidth: Post0Design.touchTarget, minHeight: Post0Design.touchTarget)
            .contentShape(Rectangle())
        }
        .accessibilityLabel("Monthly video usage")
        .accessibilityValue(value.detail)
        .accessibilityIdentifier("settingsUsageButton")
    }

    private var connections: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Connections").font(.headline).accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
                NavigationLink {
                    ScrollView { channels.frame(maxWidth: 520).padding(Post0Design.pagePadding) }
                        .background(Post0Design.canvas.ignoresSafeArea())
                        .navigationTitle("Social channels")
                        .navigationBarTitleDisplayMode(.inline)
                        .post0NavigationBar()
                } label: {
                    let layout = typeSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                        : AnyLayout(HStackLayout(spacing: 12))
                    layout {
                        if !typeSize.isAccessibilitySize {
                            Image(systemName: "person.2").frame(width: 24).accessibilityHidden(true)
                        }
                        Text("Social channels")
                        if !typeSize.isAccessibilitySize { Spacer() }
                        if accounts.contains(where: { $0.availability != .ready && $0.availability != .paused }) {
                            Text("Reconnect").font(.footnote).foregroundStyle(Post0Design.attention)
                        }
                        Text(String(accounts.count)).foregroundStyle(Post0Design.muted)
                        if !typeSize.isAccessibilitySize {
                            Image(systemName: "chevron.right").font(.footnote.weight(.semibold))
                                .foregroundStyle(Post0Design.muted).accessibilityHidden(true)
                        }
                    }
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .accessibilityIdentifier("settingsChannels")
                Divider()
                NavigationLink {
                    ConnectedAppsView(session: session, scope: ownerScope, profile: current, fixture: fixture)
                } label: { row("Connected apps", icon: "square.grid.2x2", indicator: "chevron.right") }
                .accessibilityIdentifier("settingsConnectedApps")
            }
            .settingsCard()
        }
    }

    private var channels: some View {
        let providers = Provider.allCases.filter { provider in accounts.contains { $0.provider == provider } }
        return VStack(alignment: .leading, spacing: 8) {
            let header = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                : AnyLayout(HStackLayout())
            header {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Channels").font(.headline).accessibilityAddTraits(.isHeader)
                    if isAuthenticated {
                        Text(current.activeName).font(.subheadline).foregroundStyle(Post0Design.muted).lineLimit(1)
                    }
                }
                if !typeSize.isAccessibilitySize { Spacer(minLength: 12) }
                Button { choosingChannel = true } label: {
                    Label("Add channel", systemImage: "plus")
                        .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
                }
                .fixedSize()
                .accessibilityIdentifier("settingsAddChannel")
            }
            if providers.isEmpty {
                Text("No channels connected").font(.subheadline).foregroundStyle(Post0Design.muted)
            } else {
                VStack(spacing: 0) {
                    ForEach(providers, id: \.self) { provider in
                        let linked = accounts.filter { $0.provider == provider }
                        let status = linked.contains(where: { $0.availability == .paused }) ? "Paused"
                            : linked.contains(where: { $0.availability != .ready }) ? "Reconnect" : nil
                        if provider != providers.first { Divider().padding(.leading, 44) }
                        Button { managing = provider } label: {
                            HStack(spacing: 12) {
                                let layout = typeSize.isAccessibilitySize
                                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                                    : AnyLayout(HStackLayout(spacing: 12))
                                layout {
                                    ChannelIcon(asset: provider.badgeAssetName, size: 32)
                                        .accessibilityHidden(true)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(provider.displayName).font(.body.weight(.medium))
                                        Text(linked.count == 1 ? linked[0].displayName : "\(linked.count) accounts")
                                            .font(.subheadline).foregroundStyle(Post0Design.muted)
                                        if typeSize.isAccessibilitySize, let status {
                                            Text(status).font(.subheadline.bold())
                                        }
                                    }
                                }
                                Spacer(minLength: 4)
                                if let status {
                                    if !typeSize.isAccessibilitySize { Text(status).font(.subheadline.bold()) }
                                } else {
                                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold))
                                        .foregroundStyle(Post0Design.muted)
                                        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                                        .accessibilityLabel("Manage channel")
                                }
                            }
                            .multilineTextAlignment(.leading)
                            .padding(.vertical, 9)
                            .contentShape(Rectangle())
                        }
                        .accessibilityIdentifier("settingsChannel.\(provider.rawValue)")
                    }
                }
                .settingsCard()
            }
        }
        .sheet(isPresented: Binding(get: { managing != nil }, set: { if !$0 { managing = nil } }), onDismiss: {
            if let provider = pendingProvider {
                pendingProvider = nil
                finish(.connect(provider))
            }
        }) {
            if let provider = managing { channelManagement(provider) }
        }
        .sheet(isPresented: $choosingChannel, onDismiss: {
            if let provider = pendingProvider {
                pendingProvider = nil
                finish(.connect(provider))
            }
        }) {
            ChannelPicker(connected: accounts.map(\.provider)) { provider in
                pendingProvider = provider
                choosingChannel = false
            }
        }
    }

    private func channelManagement(_ provider: Provider) -> some View {
        NavigationStack {
            List {
                ForEach(accounts.filter { $0.provider == provider }) { account in
                    let paused = account.availability == .paused
                    VStack(alignment: .leading, spacing: 6) {
                        Text(account.displayName).font(.headline)
                        if isAuthenticated && (paused || account.availability == .ready) {
                            Button(paused ? "Resume channel" : "Pause channel") {
                                guard !fixture, let ownerScope else { return }
                                switching = true
                                Task {
                                    defer { switching = false }
                                    do { try await onPause(account.id, !paused, ownerScope) }
                                    catch { channelError = true }
                                }
                            }
                            .disabled(fixture || switching)
                        } else if isAuthenticated {
                            Button(account.availability == .reconnectRequired ? "Reconnect" : "Finish setup") {
                                pendingProvider = provider
                                managing = nil
                            }
                        }
                        Button("Remove channel", role: .destructive) { removing = account }
                            .accessibilityIdentifier("removeChannel." + account.id.rawValue)
                            .disabled(fixture || switching)
                    }
                    .buttonStyle(.borderless)
                }
                Button("Add another account") {
                    pendingProvider = provider
                    managing = nil
                }
            }
            .disabled(switching)
            .scrollContentBackground(.hidden)
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle(provider.displayName)
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { managing = nil }.disabled(switching)
                }
            }
            .alert("Remove channel?", isPresented: Binding(
                get: { removing != nil }, set: { if !$0 { removing = nil } }
            ), presenting: removing) { account in
                Button("Cancel", role: .cancel) {}
                Button("Remove", role: .destructive) {
                    guard !fixture, let ownerScope else { return }
                    switching = true
                    Task {
                        defer { switching = false }
                        do {
                            try await onRemove(account.id, ownerScope)
                            managing = nil
                        } catch { channelError = true }
                    }
                }
            } message: { account in
                Text("This disconnects \(account.displayName) from this workspace and removes its drafts, scheduled posts and post history from Post0. Posts already published on \(provider.displayName) will stay online.")
            }
            .alert("Couldn’t update the channel", isPresented: $channelError) {
                Button("OK", role: .cancel) {}
            } message: { Text("Refresh your channels and try again.") }
        }
        .interactiveDismissDisabled(switching)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(Post0Design.canvas)
    }

    private var deleteButton: some View {
        Button(role: .destructive) {
            deleting = true
            Task {
                defer { deleting = false }
                do {
                    deletionInfo = fixture
                        ? Post0Session.DeletionInfo(hasSubscription: true, hasAdditionalMembers: true)
                        : try await session.deletionInfo()
                } catch { deleteFailed = true }
            }
        } label: {
            row(deleting ? "Please wait…" : "Delete account", icon: "trash", indicator: nil)
                .foregroundStyle(Post0Design.failure)
        }
        .disabled(!fixture && ((isAuthenticated && profile == nil) || ownerScope == nil))
        .accessibilityIdentifier("deleteAccountButton")
        .alert("Delete your Post0 account?", isPresented: Binding(
            get: { deletionInfo != nil }, set: { if !$0 { deletionInfo = nil } }
        ), presenting: deletionInfo) { info in
            Button("Cancel", role: .cancel) {}
            Button("Delete account", role: .destructive) {
                if info.requiresAppleReauthentication == true || info.requiresAppleManualRevocation == true {
                    manualRevocation = info.requiresAppleManualRevocation == true
                    showingAppleDeletion = true
                } else {
                    deleteConfirmedAccount()
                }
            }
        } message: { info in
            if accountState == .guest {
                Text("This permanently deletes your guest account, its connected channels, drafts, media and scheduled posts.")
            } else {
                Text("This permanently deletes \(profile?.email ?? "your account") and any workspace where you’re the only owner, including its channels and posts. You’ll leave other workspaces."
                     + (info.hasAdditionalMembers ? " Other members lose access to deleted workspaces." : "")
                     + (info.hasSubscription ? " Web subscriptions for deleted workspaces will be canceled." : "")
                     + " Cancel App Store subscriptions separately in Apple Settings to stop renewals.")
            }
        }
        .sheet(isPresented: $showingAppleDeletion) {
            appleDeletion
        }
        .alert("Couldn’t delete your account", isPresented: $deleteFailed) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Check your connection and subscription status, then try again or contact support.")
        }
    }

    private func deleteConfirmedAccount(apple: Post0Session.AppleRevocation? = nil) {
        guard !fixture, !deleting, let ownerScope else { return }
        let workspaces = profile?.choices.map(\.id) ?? []
        deleting = true
        Task {
            defer { deleting = false }
            do {
                try await session.deleteAccount(expectedScope: ownerScope, apple: apple)
                showingAppleDeletion = false
                await onDeleted(ownerScope, workspaces)
                await onSignOut()
                dismiss()
            } catch Post0Session.DeletionError.appleRevocationFailed {
                manualRevocation = true
                showingAppleDeletion = true
            } catch { deleteFailed = true }
        }
    }

    private var appleDeletion: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if !manualRevocation {
                        Text("Use the Apple Account linked to Post0 to revoke access and permanently delete your Post0 account.")
                        SignInWithAppleButton(.continue, onRequest: { request in
                            request.requestedScopes = []
                        }, onCompletion: { result in
                            if case .failure(let error) = result,
                               (error as? ASAuthorizationError)?.code == .canceled { return }
                            guard case .success(let authorization) = result,
                                  let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                                  let data = credential.authorizationCode,
                                  let code = String(data: data, encoding: .utf8), !code.isEmpty else {
                                manualRevocation = true
                                return
                            }
                            deleteConfirmedAccount(apple: .authorizationCode(code))
                        })
                        .frame(height: Post0Design.actionHeight)
                        .clipShape(Capsule())
                        Button("Disconnect manually") { manualRevocation = true }
                            .buttonStyle(Post0SecondaryButtonStyle())
                    } else {
                        Text("After deleting your account, open iPhone Settings, tap your name, choose Sign in with Apple, then select Post0 and tap Delete to revoke access.")
                        Link("View Apple’s instructions", destination: URL(string: "https://support.apple.com/en-us/102571")!)
                        Button(role: .destructive) {
                            deleteConfirmedAccount(apple: .manual)
                        } label: {
                            row("Delete Post0 account", icon: "trash", indicator: nil)
                                .foregroundStyle(Post0Design.failure)
                        }
                        .settingsCard()
                    }
                    if deleting { ProgressView() }
                }
                .padding(Post0Design.pagePadding)
            }
            .background(Post0Design.canvas.ignoresSafeArea())
            .navigationTitle("Disconnect Apple")
            .navigationBarTitleDisplayMode(.inline)
            .post0NavigationBar()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { showingAppleDeletion = false }
                }
            }
        }
        .disabled(deleting)
        .interactiveDismissDisabled(deleting)
        .presentationDetents([.medium, .large])
        .presentationBackground(Post0Design.canvas)
        .alert("Couldn’t delete your account", isPresented: $deleteFailed) {
            Button("OK", role: .cancel) {}
        } message: { Text("Check your connection and try again.") }
    }

    private var help: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Help and legal").font(.headline).accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
                Link(destination: AppConfiguration.supportURL) {
                    row("Contact support", icon: "envelope")
                }
                .accessibilityIdentifier("helpLink")
                Divider()
                Link(destination: session.configuration.privacyPolicyURL) {
                    row("Privacy policy", icon: "hand.raised")
                }
                .accessibilityIdentifier("privacyPolicyLink")
                Divider()
                Link(destination: session.configuration.termsOfServiceURL) {
                    row("Terms of service", icon: "doc.text")
                }
                .accessibilityIdentifier("termsOfServiceLink")
            }
            .settingsCard()
        }
    }

    private func row(_ title: String, icon: String, indicator: String? = "arrow.up.right") -> some View {
        HStack(spacing: 12) {
            if !typeSize.isAccessibilitySize {
                Image(systemName: icon).frame(width: 24).accessibilityHidden(true)
            }
            Text(title).multilineTextAlignment(.leading)
            Spacer()
            if let indicator, !typeSize.isAccessibilitySize {
                Image(systemName: indicator)
                    .font(.footnote.weight(.semibold)).foregroundStyle(Post0Design.muted)
                    .accessibilityHidden(true)
            }
        }
        .padding(.vertical, 10)
        .frame(minHeight: 60)
        .contentShape(Rectangle())
    }

    private var signOutButton: some View {
        Button { confirmSignOut = true } label: {
            row(isSigningOut ? "Logging out…" : "Log out", icon: "rectangle.portrait.and.arrow.right", indicator: nil)
                .foregroundStyle(Post0Design.ink)
        }
        .accessibilityIdentifier("signOutButton")
        // An alert, not a confirmation dialog: on iOS 26 a confirmation dialog
        // turns into a popover pointing at the row, which looks like a tooltip.
        .alert("Log out of Post0?", isPresented: $confirmSignOut) {
            Button("Cancel", role: .cancel) {}
            Button("Log out") {
                Task {
                    isSigningOut = true
                    await onSignOut()
                    isSigningOut = false
                    dismiss()
                }
            }
        } message: {
            Text("You can log back in any time.")
        }
    }

    /// The sheet closes first, because the action may open another one.
    private func finish(_ action: Action) {
        guard !isTab else { return perform(action) }
        nextAction = action
        dismiss()
    }

    private func perform(_ action: Action) {
        switch action {
        case .connect(let provider): onConnect(provider)
        case .plans: onShowPro()
        case .replay: onResetOnboarding()
        }
    }
}

private struct StackingLabeledContentStyle: LabeledContentStyle {
    @Environment(\.dynamicTypeSize) private var typeSize

    func makeBody(configuration: Configuration) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
            : AnyLayout(HStackLayout(spacing: 12))
        layout {
            configuration.label
            if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
            configuration.content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

private extension View {
    func settingsCard() -> some View {
        padding(.horizontal, 16)
            .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
    }
}
