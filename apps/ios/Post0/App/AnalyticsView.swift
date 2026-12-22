import Charts
import SwiftUI

/// One metric of a channel over the chosen days, as `GET /analytics/:integration` returns it for the web's Analytics page.
/// The numbers are fetched each time and never stored on the device.
struct ChannelMetric: Decodable, Identifiable, Equatable, Sendable {
    struct Point: Decodable, Equatable, Sendable {
        let date: String
        let total: Double

        private enum CodingKeys: String, CodingKey { case date, total }

        init(from decoder: Decoder) throws {
            let values = try decoder.container(keyedBy: CodingKeys.self)
            date = try values.decode(String.self, forKey: .date)
            if let number = try? values.decode(Double.self, forKey: .total) {
                total = number
            } else {
                total = Double(try values.decode(String.self, forKey: .total)) ?? 0
            }
        }
    }

    let label: String
    let data: [Point]
    let percentageChange: Double?
    /// Set for rates such as engagement, which the web averages over the days instead of adding them up.
    let average: Bool?

    var id: String { label }

    var summary: String {
        let sum = data.reduce(0) { $0 + $1.total }
        if average == true {
            let value = data.isEmpty ? 0 : sum / Double(data.count)
            return value.formatted(.number.precision(.fractionLength(2))) + "%"
        }
        return Int(sum.rounded()).formatted()
    }
}

enum ChannelAnalyticsError: LocalizedError, Equatable {
    case unavailable(String), offline

    var errorDescription: String? {
        switch self {
        case .unavailable(let message): message
        case .offline: "Post0 couldn’t load analytics. Check your connection and try again."
        }
    }
}

struct AnalyticsClient {
    let configuration: SessionConfiguration
    let transport: any PublishingTransport

    func metrics(channelID: String, days: Int) async throws -> [ChannelMetric] {
        let url = configuration.apiURL(path: "analytics/\(channelID)")
            .appending(queryItems: [URLQueryItem(name: "date", value: String(days))])
        let data: Data
        let response: HTTPURLResponse
        do {
            (data, response) = try await transport.send(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        } catch is URLError {
            throw ChannelAnalyticsError.offline
        }
        switch response.statusCode {
        case 200, 201:
            guard let metrics = try? JSONDecoder().decode([ChannelMetric].self, from: data) else {
                throw ChannelAnalyticsError.offline
            }
            return metrics
        case 422:
            struct Failure: Decodable { let message: String }
            let message = (try? JSONDecoder().decode(Failure.self, from: data))?.message
            throw ChannelAnalyticsError.unavailable(message ?? "This channel doesn’t share analytics yet.")
        default:
            throw ChannelAnalyticsError.offline
        }
    }
}

extension Provider {
    /// The channels the web's Analytics page reads. LinkedIn is left out because only Pages share analytics,
    /// and the app can't tell a Page from a profile.
    var sharesAnalytics: Bool {
        switch self {
        case .instagram, .tiktok, .youtube, .facebook, .threads, .x, .pinterest: true
        case .linkedin: false
        }
    }
}

struct AnalyticsView: View {
    let channels: [ChannelSummary]
    let load: (String, Int) async throws -> [ChannelMetric]

    @State private var channelID: String?
    @State private var days = 7
    @State private var metrics: [ChannelMetric] = []
    @State private var failure: ChannelAnalyticsError?
    @State private var loading = false

    private static let periods = [7, 30, 90]

    private var selected: ChannelSummary? {
        channels.first { $0.id == channelID } ?? channels.first
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                if channels.isEmpty {
                    PostsPlaceholder(title: "No analytics yet",
                                     detail: "Connect Instagram, TikTok, YouTube, Facebook, Threads, X or Pinterest to see how your posts do.",
                                     pose: .standing)
                } else {
                    channelPicker
                    periodPicker
                    results
                }
            }
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 16)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .refreshable { await reload() }
        .task(id: "\(selected?.id ?? "")|\(days)") { await reload() }
        .accessibilityIdentifier("analytics")
    }

    private var channelPicker: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 4) {
                ForEach(channels) { channel in
                    let isSelected = channel.id == selected?.id
                    Button { channelID = channel.id } label: {
                        ChannelTile(channel: channel, selected: isSelected).frame(width: 76)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(channel.name), \(channel.provider.displayName)")
                    .accessibilityAddTraits(isSelected ? .isSelected : [])
                }
            }
            .padding(.horizontal, Post0Design.pagePadding)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -Post0Design.pagePadding)
    }

    private var periodPicker: some View {
        HStack(spacing: 8) {
            ForEach(Self.periods, id: \.self) { period in
                let isSelected = period == days
                Button { days = period } label: {
                    Text("\(period) days").filterChip(selected: isSelected)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
    }

    @ViewBuilder
    private var results: some View {
        if let failure {
            VStack(spacing: 12) {
                PostsPlaceholder(title: "No numbers to show", detail: failure.localizedDescription, pose: .standing)
                TryAgainButton(identifier: "analyticsRetry") { Task { await reload() } }
            }
        } else if loading && metrics.isEmpty {
            ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
        } else if metrics.isEmpty {
            PostsPlaceholder(title: "No numbers yet",
                             detail: "Post to this channel, then check back for views and followers.", pose: .standing)
        } else {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12, alignment: .top)], spacing: 12) {
                ForEach(metrics) { MetricCard(metric: $0) }
            }
        }
    }

    private func reload() async {
        guard let channel = selected else { return }
        loading = true
        defer { loading = false }
        do {
            let loaded = try await load(channel.id, days)
            guard channel.id == selected?.id else { return }
            metrics = loaded
            failure = nil
        } catch is CancellationError {
        } catch let error as ChannelAnalyticsError {
            metrics = []
            failure = error
        } catch {
            metrics = []
            failure = .offline
        }
    }
}

private struct MetricCard: View {
    let metric: ChannelMetric

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(metric.label)
                .font(.subheadline)
                .foregroundStyle(Post0Design.muted)
                .lineLimit(2)
            Text(metric.summary)
                .font(.title2.bold())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            if let change = metric.percentageChange, change != 0 {
                Label(abs(change).formatted(.number.precision(.fractionLength(0...1))) + "%",
                      systemImage: change > 0 ? "arrow.up.right" : "arrow.down.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(change > 0 ? Post0Design.success : Post0Design.failure)
            }
            if Set(metric.data.map(\.total)).count > 1 {
                Chart(Array(metric.data.enumerated()), id: \.offset) { item in
                    LineMark(x: .value("Day", item.offset), y: .value(metric.label, item.element.total))
                        .interpolationMethod(.monotone)
                        .foregroundStyle(Post0Design.ink)
                }
                .chartXAxis(.hidden)
                .chartYAxis(.hidden)
                .frame(height: 36)
                .accessibilityHidden(true)
            } else {
                // Keeps every card in a row the same height when one metric has no trend to draw.
                Color.clear.frame(height: 36)
            }
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .padding(14)
        .postCard()
        .accessibilityElement(children: .combine)
    }
}
