import SwiftUI

private enum OfferStyle {
    static let background = Color.white
    static let ink = Color.black
    static let blue = Color.black
    static let muted = Color.black.opacity(0.64)
}

struct Post0PaywallView: View {
    @ObservedObject var store: Post0SubscriptionStore
    let onFreePost: () -> Void
    let onSubscribed: () -> Void
    let preview: Bool
    @State private var selected: Post0Plan = .yearly
    @State private var reviewingTrial = false

    init(store: Post0SubscriptionStore, onFreePost: @escaping () -> Void, onSubscribed: @escaping () -> Void,
         preview: Bool, previewTrial: Bool = false) {
        self.store = store
        self.onFreePost = onFreePost
        self.onSubscribed = onSubscribed
        self.preview = preview
        _reviewingTrial = State(initialValue: previewTrial)
    }

    private var trial: Post0Trial? {
        if preview && selected == .yearly { return Post0Trial(value: 7, unit: .day) }
        return store.trials[selected]
    }
    private var price: String? {
        if preview { return "Price shown by App Store" }
        return store.packages[selected]?.storeProduct.localizedPriceString
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                if reviewingTrial, let trial {
                    Post0TrialTimelineView(plan: selected, trial: trial, price: price ?? "", onBack: { reviewingTrial = false })
                } else {
                    offerContent
                }
            }
            .frame(maxWidth: 480)
            .padding(.horizontal, 25)
            .frame(maxWidth: .infinity)
        }
        .safeAreaInset(edge: .bottom) { actionBar }
        .background(OfferStyle.background.ignoresSafeArea())
        .foregroundStyle(OfferStyle.ink)
        .task { if !preview { await store.load() } }
        .onChange(of: store.packages.count) { _, _ in
            if !preview, store.packages[selected] == nil,
               let first = Post0Plan.allCases.first(where: { store.packages[$0] != nil }) {
                selected = first
            }
        }
        .accessibilityIdentifier(reviewingTrial ? "post0TrialTimeline" : "post0Paywall")
    }

    private var header: some View {
        HStack {
            SeagullMascot(pose: .cheering, size: 42)
            Text(preview ? "POST0 PRO PREVIEW" : "POST0 PRO")
                .font(.system(size: 14, weight: .heavy, design: .rounded))
                .tracking(2)
                .foregroundStyle(OfferStyle.blue)
            Spacer()
            Button(preview ? "One free post" : "Save without Pro", action: onFreePost)
                .font(.subheadline.weight(.semibold))
                .disabled(store.isPurchasing)
                .accessibilityIdentifier("post0FreePostTopButton")
        }
        .padding(.top, 22)
    }

    private var offerContent: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Keep posting with Pro.")
                .font(.system(size: 32, weight: .bold, design: .rounded))
                .tracking(-1.4)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 24)
                .accessibilityIdentifier("post0PaywallTitle")
            VStack(alignment: .leading, spacing: 10) {
                benefit("Schedule posts", "calendar.badge.clock")
                benefit("Publish beyond your first post", "arrow.triangle.2.circlepath")
            }
            .padding(15)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.white.opacity(0.75), in: RoundedRectangle(cornerRadius: 19))
            .padding(.top, 18)

            Text("Choose a plan")
                .font(.caption.weight(.semibold))
                .foregroundStyle(OfferStyle.muted)
                .padding(.top, 18)
                .padding(.bottom, 8)

            ForEach(Post0Plan.allCases) { plan in
                planRow(plan)
            }

            if store.isLoading { ProgressView("Loading plans from App Store").padding(.top, 14) }
            if let notice = store.notice {
                Text(notice)
                    .font(.footnote)
                    .foregroundStyle(OfferStyle.muted)
                    .padding(.top, 14)
            }
            Text("Subscriptions renew automatically unless canceled. Apple confirms the price and terms before purchase.")
                .font(.footnote)
                .foregroundStyle(OfferStyle.muted)
                .padding(.top, 18)
                .padding(.bottom, 20)
        }
    }

    private func benefit(_ title: String, _ symbol: String) -> some View {
        Label {
            Text(title).font(.system(size: 14, weight: .medium)).fixedSize(horizontal: false, vertical: true)
        } icon: {
            Image(systemName: symbol).font(.system(size: 19)).foregroundStyle(OfferStyle.blue).frame(width: 28)
        }
    }

    private func planRow(_ plan: Post0Plan) -> some View {
        let package = store.packages[plan]
        let isSelected = selected == plan
        return Button {
            selected = plan
            reviewingTrial = false
        } label: {
            HStack(spacing: 12) {
                Image(systemName: isSelected ? "largecircle.fill.circle" : "circle")
                    .font(.system(size: 24))
                    .foregroundStyle(isSelected ? OfferStyle.blue : OfferStyle.muted)
                VStack(alignment: .leading, spacing: 3) {
                    Text(plan.title).font(.headline)
                    if let trial = preview && plan == .yearly ? Post0Trial(value: 7, unit: .day) : store.trials[plan] {
                        Text("\(trial.duration) free trial")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(OfferStyle.blue)
                    }
                }
                Spacer()
                Text(preview ? "App Store price" : package?.storeProduct.localizedPriceString ?? "Price unavailable")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(package == nil ? OfferStyle.muted : OfferStyle.ink)
            }
            .padding(13)
            .frame(maxWidth: .infinity)
            .background(.white.opacity(0.82), in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(isSelected ? OfferStyle.blue : OfferStyle.muted.opacity(0.25), lineWidth: isSelected ? 2 : 1))
        }
        .buttonStyle(.plain)
        .padding(.bottom, 9)
        .accessibilityIdentifier("post0Plan.\(plan.rawValue)")
    }

    private var actionBar: some View {
        VStack(spacing: 10) {
            Button {
                guard store.packages[selected] != nil || preview else { return }
                if trial != nil && !reviewingTrial {
                    reviewingTrial = true
                } else if !preview {
                    Task { if await store.purchase(selected) { onSubscribed() } }
                }
            } label: {
                Text(preview && reviewingTrial ? "Preview only" : store.isPurchasing ? "Opening App Store…" : reviewingTrial ? "Start free trial" : trial == nil ? "Continue with Pro" : "Review free trial")
                .font(.headline)
                .frame(maxWidth: .infinity, minHeight: 52)
            }
            .buttonStyle(Post0PrimaryButtonStyle())
            .disabled((store.packages[selected] == nil && !(preview && !reviewingTrial && trial != nil)) || store.isPurchasing)
            .accessibilityIdentifier("post0PaywallPrimaryButton")

            Button(preview ? "Continue with one free post" : "Continue and save your post", action: onFreePost)
                .font(.subheadline.weight(.semibold))
                .frame(minHeight: 36)
                .disabled(store.isPurchasing)
                .accessibilityIdentifier("post0FreePostButton")

            Button("Restore purchases") { Task { await store.restore(); if store.isPro { onSubscribed() } } }
                .font(.footnote)
                .foregroundStyle(OfferStyle.muted)
                .disabled(!store.isConfigured || store.isPurchasing)
                .accessibilityIdentifier("post0RestoreButton")
        }
        .frame(maxWidth: 480)
        .padding(.horizontal, 25)
        .padding(.top, 14)
        .padding(.bottom, 8)
        .background(OfferStyle.background)
    }
}

private struct Post0TrialTimelineView: View {
    let plan: Post0Plan
    let trial: Post0Trial
    let price: String
    let onBack: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button("Plans", systemImage: "chevron.left", action: onBack)
                .font(.subheadline.weight(.semibold))
                .padding(.top, 12)
            Text("Your \(trial.duration) trial")
                .font(.system(size: 36, weight: .bold, design: .rounded))
                .tracking(-1.3)
                .padding(.top, 10)
            VStack(alignment: .leading, spacing: 0) {
                timelineRow("Today", "Start your trial", "Full Post0 Pro access. No charge today.", icon: "play.circle.fill")
                timelineRow("Before renewal", "Cancel anytime", "Manage your subscription in the App Store.", icon: "calendar.badge.clock")
                timelineRow(trial.estimatedEnd?.formatted(.dateTime.month(.abbreviated).day()) ?? "Trial end", "\(plan.title) plan begins", "\(price) per \(plan.cadence), unless you cancel.", icon: "checkmark.circle.fill")
            }
            .padding(16)
            .background(.white.opacity(0.78), in: RoundedRectangle(cornerRadius: 22))
            .padding(.top, 16)

            Text("Apple confirms the dates and terms before purchase.")
                .font(.footnote)
                .foregroundStyle(OfferStyle.muted)
                .padding(.top, 12)
        }
    }

    private func timelineRow(_ date: String, _ title: String, _ detail: String, icon: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: icon)
                .font(.system(size: 22))
                .foregroundStyle(OfferStyle.blue)
                .frame(width: 27)
            VStack(alignment: .leading, spacing: 5) {
                Text(date).font(.caption.weight(.semibold)).foregroundStyle(OfferStyle.blue)
                Text(title).font(.headline)
                Text(detail).font(.subheadline).foregroundStyle(OfferStyle.muted)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 9)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
