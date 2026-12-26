import SwiftUI

private extension Post0Plan {
    var previewPrice: String {
        switch self {
        case .monthly: "$14.99"
        case .yearly: "$99.99"
        }
    }
}

struct Post0PaywallView: View {
    @ObservedObject var store: Post0SubscriptionStore
    let onFreePost: () -> Void
    let onSubscribed: () -> Void
    let preview: Bool
    let returningUser: Bool
    let userID: BillingIdentity?
    @State private var selected: Post0Plan = .yearly
    @State private var reminderEnabled = true
    @State private var showReminderAlert = false
    @State private var closeAfterReminderAlert = false
    @State private var reviewingTrial = false
    @State private var preparingPrices = true
    private var checkingPrices: Bool { !preview && (preparingPrices || store.isLoading) }
    @Environment(\.dynamicTypeSize) private var typeSize

    init(store: Post0SubscriptionStore, onFreePost: @escaping () -> Void, onSubscribed: @escaping () -> Void,
         preview: Bool, previewTrial: Bool = false, returningUser: Bool = false, userID: BillingIdentity? = nil) {
        self.userID = userID
        self.store = store
        self.onFreePost = onFreePost
        self.onSubscribed = onSubscribed
        self.preview = preview
        self.returningUser = returningUser
        _reviewingTrial = State(initialValue: previewTrial)
        if !preview, let userID {
            let key = Post0TrialReminder.identifier(for: userID) + ".enabled"
            _reminderEnabled = State(initialValue: UserDefaults.standard.object(forKey: key) as? Bool ?? true)
        }
    }

    private func trial(for plan: Post0Plan) -> Post0Trial? {
        preview ? Post0Trial(value: 7, unit: .day) : store.trials[plan]
    }

    private func price(for plan: Post0Plan) -> String? {
        preview ? plan.previewPrice : store.packages[plan]?.storeProduct.localizedPriceString
    }

    private var availablePlans: [Post0Plan] {
        Post0Plan.allCases.filter { price(for: $0) != nil }
    }

    private var isReview: Bool { reviewingTrial && trial(for: selected) != nil }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                header
                if isReview, let trial = trial(for: selected), let price = price(for: selected) {
                    trialDetails(trial, price: price)
                } else {
                    plans
                }
                if let notice = store.notice, !preview {
                    Text(notice)
                        .font(.subheadline)
                        .foregroundStyle(Post0Design.muted)
                        .accessibilityIdentifier("post0SubscriptionNotice")
                }
                actions
            }
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 12)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .accessibilityIdentifier(isReview ? "post0TrialTimeline" : "post0Paywall")
        .background(Post0Design.canvas)
        .tint(Post0Design.ink)
        .foregroundStyle(Post0Design.ink)
        .onChange(of: reminderEnabled) { _, enabled in
            guard !preview, let userID else { return }
            UserDefaults.standard.set(enabled, forKey: Post0TrialReminder.identifier(for: userID) + ".enabled")
        }
        .alert("Reminder unavailable", isPresented: $showReminderAlert) {
            Button("OK") { if closeAfterReminderAlert { onSubscribed() } }
        } message: {
            Text("Your trial started, but Post0 couldn't set a reminder. Check your renewal date in App Store subscriptions.")
        }
        .task { if !preview { await loadForAccount() } }
        .onChange(of: availablePlans, initial: true) { _, plans in
            if !plans.contains(selected), let first = plans.first {
                selected = first
                reviewingTrial = false
            }
        }
    }

    private var header: some View {
        HStack(spacing: 8) {
            if isReview {
                Button { reviewingTrial = false } label: {
                    Image(systemName: "chevron.backward")
                        .font(.body.weight(.semibold))
                        .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .disabled(store.isPurchasing)
                .accessibilityLabel("Back")
            } else {
                Text("POST0").font(.system(.headline, design: .rounded, weight: .heavy)).tracking(2)
                    .lineLimit(1).fixedSize()
                Text("PRO")
                    .font(.caption.bold())
                    .lineLimit(1).fixedSize()
                    .foregroundStyle(Post0Design.actionText)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Post0Design.ink, in: Capsule())
            }
            Spacer(minLength: 4)
            if preview {
                Text("US preview").font(.caption).foregroundStyle(Post0Design.muted).lineLimit(1)
            }
            Button(action: onFreePost) {
                Image(systemName: "xmark")
                    .font(.body.weight(.semibold))
                    .frame(width: Post0Design.touchTarget, height: Post0Design.touchTarget, alignment: .trailing)
                    .contentShape(Rectangle())
            }
            .disabled(store.isPurchasing)
            .accessibilityLabel("Close")
            .accessibilityIdentifier("post0FreePostTopButton")
        }
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private func hero(_ title: String) -> some View {
        Text(title)
            .font(.system(.largeTitle, design: .rounded, weight: .bold))
            .tracking(-1.1)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("post0PaywallTitle")
    }

    @ViewBuilder private var plans: some View {
        hero("Post unlimited videos.")
        Text("Free plan · 5 videos/month per workspace")
            .font(.subheadline)
            .foregroundStyle(Post0Design.muted)
        if checkingPrices {
            ProgressView("Checking App Store prices…")
                .frame(maxWidth: .infinity, minHeight: 120)
        } else {
            VStack(spacing: 10) {
                ForEach(availablePlans) { plan in
                    if let price = price(for: plan) {
                        planRow(plan, price: price)
                    }
                }
            }
        }
    }

    private func planRow(_ plan: Post0Plan, price: String) -> some View {
        let chosen = selected == plan
        return Button {
            selected = plan
            reviewingTrial = false
        } label: {
            HStack(spacing: 12) {
                Image(systemName: chosen ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .foregroundStyle(chosen ? Post0Design.ink : Post0Design.border)
                    .accessibilityHidden(true)
                let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout())
                layout {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(plan.title).font(.headline)
                        if let trial = trial(for: plan) {
                            Text("\(trial.durationAdjective) free trial")
                                .font(.footnote)
                                .foregroundStyle(Post0Design.muted)
                        }
                    }
                    if !typeSize.isAccessibilitySize { Spacer(minLength: 2) }
                    Text("\(price) / \(plan.cadence)")
                        .font(.subheadline.weight(.semibold))
                        .monospacedDigit()
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 15)
            .padding(.vertical, 13)
            .background(chosen ? Post0Design.selectedFill : Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous)
                    .strokeBorder(chosen ? Post0Design.ink : Post0Design.border, lineWidth: chosen ? 2 : 1)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(store.isPurchasing)
        .accessibilityAddTraits(chosen ? .isSelected : [])
        .accessibilityIdentifier("post0Plan.\(plan.rawValue)")
    }

    @ViewBuilder private func trialDetails(_ trial: Post0Trial, price: String) -> some View {
        hero("Your \(trial.durationAdjective) free trial")
        VStack(alignment: .leading, spacing: 0) {
            milestone("Today", "Full Pro access. No charge.", symbol: "sparkles")
            if let end = trial.estimatedEnd, let date = Post0TrialReminder.fireDate(expiration: end) {
                milestone(date.formatted(.dateTime.day().month(.wide)), "Remind me", symbol: "bell", reminder: $reminderEnabled)
            }
            milestone(trial.estimatedEnd?.formatted(.dateTime.day().month(.wide)) ?? "After the trial",
                      "\(price) per \(selected.cadence) unless canceled.",
                      symbol: "creditcard", last: true)
        }
        .padding(18)
        .background(Post0Design.card, in: RoundedRectangle(cornerRadius: Post0Design.cardRadius, style: .continuous))
        Text("Dates are estimates. Manage or cancel in the App Store.")
            .font(.footnote)
            .foregroundStyle(Post0Design.muted)
    }

    private func milestone(_ title: String, _ detail: String, symbol: String, last: Bool = false, reminder: Binding<Bool>? = nil) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 14))
        return layout {
            Image(systemName: symbol)
                .font(.system(size: 17, weight: .semibold))
                .frame(width: 38, height: 38)
                .background(Post0Design.quietFill, in: Circle())
                .foregroundStyle(Post0Design.ink)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.headline)
                Text(detail)
                    .font(.subheadline)
                    .foregroundStyle(Post0Design.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let reminder {
                if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
                Toggle("Remind me on " + title, isOn: reminder)
                    .labelsHidden()
                    .disabled(store.isPurchasing)
                    .accessibilityIdentifier("trialReminderToggle")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, last ? 0 : 24)
        .background(alignment: .leading) {
            if !last && !typeSize.isAccessibilitySize {
                Rectangle().fill(Post0Design.border)
                    .frame(width: 2)
                    .padding(.top, 38)
                    .padding(.leading, 18)
            }
        }
    }

    private var buttonTitle: String {
        if store.isPurchasing { return "Opening App Store…" }
        if checkingPrices { return "Checking prices…" }
        if !preview && (price(for: selected) == nil || !store.canBill(userID)) { return "Try again" }
        if isReview { return preview ? "Trial preview" : "Start free trial" }
        return trial(for: selected) == nil ? "Subscribe" : "Review free trial"
    }

    private var actions: some View {
        VStack(spacing: 0) {
            if let price = price(for: selected), !checkingPrices {
                let renewal = trial(for: selected) == nil ? "Renews" : "After trial, renews"
                Text("\(renewal) at \(price)/\(selected.cadence) until canceled.")
                    .font(.footnote)
                    .foregroundStyle(Post0Design.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 12)
            }
            Button(action: proceed) {
                Text(buttonTitle)
            }
            .buttonStyle(Post0PrimaryButtonStyle())
            .disabled(store.isPurchasing || checkingPrices || (preview && isReview))
            .accessibilityIdentifier("post0PaywallPrimaryButton")
            if !returningUser {
                Button("Continue without Pro", action: onFreePost)
                    .font(.subheadline.weight(.semibold))
                    .frame(minHeight: 44)
                    .disabled(store.isPurchasing)
                    .accessibilityIdentifier("post0FreePostButton")
            }
            let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout()) : AnyLayout(HStackLayout(spacing: 18))
            layout {
                Button("Restore purchases") {
                    Task {
                        await store.restore(userID: userID)
                        if store.plan(for: userID).isPro { onSubscribed() }
                    }
                }
                .disabled(preview || !store.canBill(userID) || store.isPurchasing || checkingPrices)
                .accessibilityIdentifier("post0RestoreButton")
                if let config = try? AppConfiguration.bundled().session {
                    Link("Terms", destination: config.termsOfServiceURL)
                    Link("Privacy", destination: config.privacyPolicyURL)
                }
            }
            .font(.footnote)
            .frame(minHeight: 44)
        }
    }

    private func loadForAccount() async {
        preparingPrices = true
        defer { preparingPrices = false }
        guard let userID else { return }
        await store.refreshIfIdle(userID)
        if store.plan(for: userID).isPro { onSubscribed(); return }
        guard store.canBill(userID) else { return }
        await store.load(for: userID)
        if store.plan(for: userID).isPro { onSubscribed() }
    }

    private func proceed() {
        if !preview, (price(for: selected) == nil || !store.canBill(userID)) {
            Task { await loadForAccount() }
        } else if !isReview, trial(for: selected) != nil {
            reviewingTrial = true
        } else if !preview {
            let remind = isReview && reminderEnabled
            Task {
                let subscribed = await store.purchase(selected, userID: userID, remindBeforeRenewal: remind)
                if store.reminderUnavailable {
                    closeAfterReminderAlert = subscribed
                    showReminderAlert = true
                } else if subscribed {
                    onSubscribed()
                }
            }
        }
    }
}
