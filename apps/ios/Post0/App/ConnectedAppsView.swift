import SwiftUI

struct AppAuthorization: Decodable, Identifiable {
    struct Client: Decodable { let name: String }

    let id: String
    let organizationId: String
    let oauthApp: Client
    let createdAt: String

    var date: Date? {
        try? Date.ISO8601FormatStyle(includingFractionalSeconds: createdAt.contains(".")).parse(createdAt)
    }
}

extension Post0Session {
    func approvedApps(scope: String) async throws -> [AppAuthorization] {
        guard state == .authenticated,
              try await PublishingClient(session: self).identityScope() == scope else { throw SessionError.staleSession }
        let request = URLRequest(url: configuration.apiURL(path: "user/approved-apps"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        let (data, response) = try await send(request)
        guard response.statusCode == 200 else { throw SessionError.invalidResponse }
        return try JSONDecoder().decode([AppAuthorization].self, from: data)
    }

    func revokeApp(_ id: String, scope: String) async throws {
        guard UUID(uuidString: id) != nil, state == .authenticated,
              try await PublishingClient(session: self).identityScope() == scope else { throw SessionError.staleSession }
        var request = URLRequest(url: configuration.apiURL(path: "user/approved-apps/" + id))
        request.httpMethod = "DELETE"
        let (data, response) = try await send(request)
        struct Result: Decodable { let success: Bool }
        guard response.statusCode == 200, try JSONDecoder().decode(Result.self, from: data).success else {
            throw SessionError.invalidResponse
        }
    }
}

struct ConnectedAppsView: View {
    let session: Post0Session
    let scope: String?
    let profile: SettingsProfile
    let fixture: Bool

    @State private var apps: [AppAuthorization]?
    @State private var selection: AppAuthorization?
    @State private var revoking: String?
    @State private var failed = false
    @State private var revokeFailed = false

    private func workspace(_ app: AppAuthorization) -> String {
        if profile.activeID == app.organizationId || scope?.hasSuffix("|" + app.organizationId) == true {
            return profile.activeName + " (current)"
        }
        if let choice = profile.choices.first(where: { $0.id == app.organizationId }) { return profile.displayName(choice) }
        return "Another workspace"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Apps you’ve authorized across your workspaces.")
                    .font(.subheadline).foregroundStyle(Post0Design.muted)
                if failed {
                    Text("Couldn’t load connected apps.")
                    Button("Try again") { Task { await load() } }.frame(minHeight: 44)
                } else if let apps {
                    if apps.isEmpty {
                        Text("No connected apps").font(.headline).padding(.vertical, 16)
                    }
                    ForEach(apps) { app in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(app.oauthApp.name).font(.headline)
                            Text(workspace(app)).font(.subheadline)
                            if let date = app.date {
                                Text("First connected \(date.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, calendar: Calendar(identifier: .gregorian))))")
                                    .font(.footnote).foregroundStyle(Post0Design.muted)
                            }
                            Divider()
                            Button(role: .destructive) { selection = app } label: {
                                Text(revoking == app.id ? "Revoking…" : "Revoke access")
                                    .foregroundStyle(Post0Design.attention)
                                    .frame(minHeight: 44)
                            }
                            .disabled(revoking != nil)
                            .accessibilityIdentifier("revoke." + app.id)
                        }
                        .padding(.horizontal, 18).padding(.top, 16).padding(.bottom, 4)
                        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius))
                    }
                } else { ProgressView() }
            }
            .frame(maxWidth: 520, alignment: .leading).padding(20)
        }
        .background(Post0Design.canvas.ignoresSafeArea())
        .navigationTitle("Connected apps")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: scope) { await load() }
        .alert("Revoke access?", isPresented: Binding(get: { selection != nil }, set: { if !$0 { selection = nil } }),
               presenting: selection) { app in
            Button("Cancel", role: .cancel) {}
            Button("Revoke", role: .destructive) { Task { await revoke(app) } }
        } message: { app in
            Text("This connection will no longer let \(app.oauthApp.name) access \(workspace(app)). You can reconnect later.")
        }
        .alert("Couldn’t revoke access. Try again.", isPresented: $revokeFailed) { Button("OK") {} }
    }

    private func load() async {
        failed = false
        apps = nil
        if fixture {
            apps = [AppAuthorization(id: "chat", organizationId: "personal", oauthApp: .init(name: "ChatGPT"), createdAt: "2026-12-01T09:00:00Z"),
                    AppAuthorization(id: "claude", organizationId: "company", oauthApp: .init(name: "Claude"), createdAt: "2026-12-02T09:00:00Z")]
            return
        }
        guard let scope else { failed = true; return }
        do {
            let result = try await session.approvedApps(scope: scope)
            if !Task.isCancelled { apps = result }
        } catch { if !Task.isCancelled { failed = true } }
    }

    private func revoke(_ app: AppAuthorization) async {
        guard revoking == nil else { return }
        revoking = app.id
        defer { revoking = nil }
        do {
            if !fixture {
                guard let scope else { throw SessionError.staleSession }
                try await session.revokeApp(app.id, scope: scope)
            }
            apps?.removeAll { $0.id == app.id }
        } catch { revokeFailed = true }
    }
}
