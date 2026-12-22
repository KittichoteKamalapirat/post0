import CryptoKit
import UserNotifications
import Combine
import Foundation
import RevenueCat
import StoreKit

enum WorkspacePlan: String, Decodable {
    case free, stripe, apple, unavailable
    var isPro: Bool { self == .stripe || self == .apple }

    static func verified(_ data: Data, for identity: BillingIdentity) -> WorkspacePlan {
        struct Status: Decodable {
            let id: String
            let orgId: String
            let post0Guest: Bool?
            let workspacePlan: WorkspacePlan
        }
        guard let status = try? JSONDecoder().decode(Status.self, from: data),
              status.id == identity.memberID, status.orgId == identity.workspaceID,
              status.post0Guest != true else { return .unavailable }
        return status.workspacePlan
    }
}


struct PlanDetails {
    let cycle: String?
    let paid: String?
    let expiration: Date?
    let willRenew: Bool
    let trial: Bool
    let complimentary: Bool

    static func cycle(for product: String) -> String? {
        switch product {
        case "post0_pro_monthly", "post0_pro_monthly_web", "post0_pro_monthly_1499": "Monthly"
        case "post0_pro_yearly", "post0_pro_yearly_web", "post0_pro_yearly_9999": "Yearly"
        case "post0_pro_weekly": "Weekly"
        default: nil
        }
    }

    static func active(in info: CustomerInfo, plan: WorkspacePlan) -> Self? {
        guard let pro = info.entitlements.active["pro"], plan.isPro else { return nil }
        if pro.store == .promotional {
            return Self(cycle: nil, paid: nil, expiration: pro.expirationDate, willRenew: false,
                        trial: false, complimentary: true)
        }
        guard plan == .apple ? pro.store == .appStore : [.stripe, .rcBilling].contains(pro.store) else { return nil }
        let sub = info.subscriptionsByProductIdentifier[pro.productIdentifier]
        let paid = sub?.store == pro.store && sub?.isActive == true && pro.periodType != .trial
            ? sub?.price?.formatted : nil
        return Self(cycle: cycle(for: pro.productIdentifier), paid: paid, expiration: pro.expirationDate,
                    willRenew: pro.willRenew, trial: pro.periodType == .trial, complimentary: false)
    }
}

enum Post0Plan: String, CaseIterable, Identifiable {
    case monthly, yearly

    var id: String { rawValue }
    var title: String { rawValue.capitalized }
    var productID: String { "post0_pro_\(rawValue)" }
    var cadence: String { switch self { case .monthly: "month"; case .yearly: "year" } }
}

struct Post0Trial {
    let value: Int
    let unit: Calendar.Component

    var durationAdjective: String {
        let label: String
        switch unit {
        case .day: label = "day"
        case .weekOfYear: return "\(value * 7)-day"
        case .month: label = "month"
        case .year: label = "year"
        default: label = "day"
        }
        return "\(value)-\(label)"
    }

    var estimatedEnd: Date? { Calendar.autoupdatingCurrent.date(byAdding: unit, value: value, to: .now) }
}

@MainActor
final class Post0SubscriptionStore: ObservableObject {
    @Published private(set) var packages: [Post0Plan: Package] = [:]
    @Published private(set) var trials: [Post0Plan: Post0Trial] = [:]
    @Published private(set) var isLoading = false
    @Published private(set) var isPurchasing = false
    @Published private var workspacePlan: WorkspacePlan = .unavailable
    private(set) var reminderUnavailable = false
    @Published private(set) var details: PlanDetails?
    @Published var notice: String?

    static let shared = Post0SubscriptionStore()
    private static var configured = false
    private(set) var isConfigured = false

    private var identity: BillingIdentity?
    private weak var session: Post0Session?
    private var revision = 0
    private init() {}

    func plan(for member: BillingIdentity?) -> WorkspacePlan {
        member != nil && member == identity && session?.state == .authenticated ? workspacePlan : .unavailable
    }

    func canBill(_ member: BillingIdentity?) -> Bool {
        guard let member, isConfigured, session?.state == .authenticated else { return false }
        return plan(for: member) == .free && Purchases.shared.appUserID == member.customerID
    }

    func configure() {
        guard !Self.configured else { isConfigured = true; return }
        guard let key = Bundle.main.object(forInfoDictionaryKey: "Post0RevenueCatAPIKey") as? String,
              key.hasPrefix("appl_"), !key.contains("PLACEHOLDER") else { return }
        Purchases.configure(withAPIKey: key)
        Self.configured = true
        isConfigured = true
    }

    func load(for member: BillingIdentity) async {
        guard isConfigured else {
            notice = "The App Store is unavailable. Try again later."
            return
        }
        guard !isLoading, canBill(member) else { return }
        isLoading = true
        notice = nil
        defer { isLoading = false }
        do {
            let offerings = try await Purchases.shared.offerings()
            guard canBill(member) else { return }
            guard let offering = offerings.current ?? offerings.all["default"] else {
                packages = [:]
                trials = [:]
                notice = "Plans are currently unavailable. Please try again later."
                return
            }
            var available: [Post0Plan: Package] = [:]
            for package in offering.availablePackages {
                if let plan = Post0Plan.allCases.first(where: { $0.productID == package.storeProduct.productIdentifier }) {
                    available[plan] = package
                }
            }
            let eligibility = await Purchases.shared.checkTrialOrIntroDiscountEligibility(
                productIdentifiers: available.values.map { $0.storeProduct.productIdentifier }
            )
            guard canBill(member) else { return }
            packages = available
            trials = available.reduce(into: [:]) { result, entry in
                let (plan, package) = entry
                let product = package.storeProduct
                guard eligibility[product.productIdentifier]?.status == .eligible,
                      let discount = product.introductoryDiscount,
                      discount.paymentMode == .freeTrial else { return }
                let unit: Calendar.Component = switch discount.subscriptionPeriod.unit {
                case .day: .day
                case .week: .weekOfYear
                case .month: .month
                case .year: .year
                }
                result[plan] = Post0Trial(value: discount.subscriptionPeriod.value, unit: unit)
            }
            if available.isEmpty { notice = "Plans are currently unavailable. Please try again later." }
        } catch {
            guard member == identity else { return }
            packages = [:]
            trials = [:]
            notice = "Could not load plans. Check your connection and try again."
        }
    }

    private func hasApplePurchase() async -> Bool {
        for await result in StoreKit.Transaction.currentEntitlements {
            // A legacy weekly receipt still counts even though it is no longer for sale.
            let productID = result.unsafePayloadValue.productID
            if productID == "post0_pro_weekly" || Post0Plan.allCases.contains(where: { $0.productID == productID }) {
                return true
            }
        }
        return false
    }

    func purchase(_ plan: Post0Plan, userID: BillingIdentity?, remindBeforeRenewal: Bool = false) async -> Bool {
        guard let userID, canBill(userID), let package = packages[plan], !isPurchasing else { return false }
        reminderUnavailable = false
        isPurchasing = true
        notice = nil
        defer { isPurchasing = false }
        do {
            let info = try await Purchases.shared.customerInfo(fetchPolicy: .fetchCurrent)
            let hasPurchase = await hasApplePurchase()
            await refresh(userID)
            guard identity == userID, !Task.isCancelled else { return false }
            if workspacePlan.isPro { return true }
            guard canBill(userID) else { return false }
            if info.entitlements["pro"]?.isActive == true || hasPurchase {
                notice = "This Apple account already has Pro. Check your workspace or restore purchases."
                return false
            }
            let result = try await Purchases.shared.purchase(package: package)
            guard identity == userID, !result.userCancelled else { return false }
            if remindBeforeRenewal, let expiration = Post0TrialReminder.expiration(in: result.customerInfo) {
                let scheduled = await Post0TrialReminder.schedule(expiration: expiration, for: userID)
                guard identity == userID else { return false }
                reminderUnavailable = !scheduled
            } else {
                UNUserNotificationCenter.current().removePendingNotificationRequests(
                    withIdentifiers: [Post0TrialReminder.identifier(for: userID)]
                )
            }
            await refresh(userID)
            guard identity == userID else { return false }
            if !workspacePlan.isPro {
                notice = "Apple completed the purchase. Post0 is still confirming access for this workspace. Try Restore purchases."
            }
            return workspacePlan.isPro
        } catch {
            if identity == userID, (error as NSError).code != ErrorCode.purchaseCancelledError.rawValue {
                notice = error.localizedDescription
            }
            return false
        }
    }

    func restore(userID: BillingIdentity?) async {
        guard let userID, canBill(userID), !isPurchasing else { return }
        isPurchasing = true
        notice = nil
        defer { isPurchasing = false }
        do {
            // Avoid transferring the Apple receipt to whichever workspace happens to be open.
            try await AppStore.sync()
            await refresh(userID)
            guard identity == userID, workspacePlan != .unavailable else { return }
            notice = workspacePlan.isPro ? "Pro access restored." : "No active plan found for this workspace. Check the workspace you used to subscribe."
        } catch {
            if identity == userID { notice = "Could not restore purchases. Please try again." }
        }
    }

    func identify(_ member: BillingIdentity, session: Post0Session) async {
        clearIdentity()
        self.identity = member
        self.session = session
        await refreshIfIdle(member)
    }

    func refreshIfIdle(_ member: BillingIdentity?) async {
        guard let member, identity == member, !isPurchasing else { return }
        await refresh(member)
        guard member == identity, workspacePlan != .unavailable, !Task.isCancelled else { return }
        guard isConfigured else {
            notice = "The App Store is unavailable. Try again later."
            return
        }
        if Purchases.shared.appUserID != member.customerID {
            do {
                _ = try await Purchases.shared.logIn(member.customerID)
                // RevenueCat's PostHog events then land on the member, not on the workspace customer.
                Purchases.shared.attribution.setPostHogUserID(member.memberID)
            } catch {
                if identity == member { notice = "Could not connect to the App Store. Try again." }
            }
            await loadDetails(member, requestID: revision)
        }
        await cancelStaleReminder(for: member)
    }

    private func cancelStaleReminder(for member: BillingIdentity) async {
        let center = UNUserNotificationCenter.current()
        let id = Post0TrialReminder.identifier(for: member)
        guard await center.pendingNotificationRequests().contains(where: { $0.identifier == id }),
              identity == member, Purchases.shared.appUserID == member.customerID, !isPurchasing,
              let info = try? await Purchases.shared.customerInfo(fetchPolicy: .fetchCurrent),
              identity == member, Purchases.shared.appUserID == member.customerID, !isPurchasing,
              Post0TrialReminder.expiration(in: info) == nil else { return }
        center.removePendingNotificationRequests(withIdentifiers: [id])
    }

    private func loadDetails(_ member: BillingIdentity, requestID: Int) async {
        guard identity == member, workspacePlan.isPro, isConfigured,
              Purchases.shared.appUserID == member.customerID else { return }
        let info = try? await Purchases.shared.customerInfo(fetchPolicy: .fetchCurrent)
        guard requestID == revision, member == identity, session?.state == .authenticated,
              Purchases.shared.appUserID == member.customerID, !Task.isCancelled else { return }
        details = info.flatMap { PlanDetails.active(in: $0, plan: workspacePlan) }
    }

    private func refresh(_ member: BillingIdentity) async {
        guard member == identity, let session, session.state == .authenticated else { return }
        revision += 1
        let requestID = revision
        let previous = workspacePlan
        let request = URLRequest(url: session.configuration.apiURL(path: "user/self"),
                                 cachePolicy: .reloadIgnoringLocalCacheData)
        let verified: WorkspacePlan
        do {
            let (data, response) = try await session.send(request)
            verified = response.statusCode == 200 ? WorkspacePlan.verified(data, for: member) : .unavailable
        } catch {
            verified = .unavailable
        }
        guard requestID == revision, identity == member, session.state == .authenticated else { return }
        if previous != verified { details = nil }
        workspacePlan = verified
        if verified == .unavailable {
            notice = "Could not verify the plan for this workspace. Try again."
        } else if previous == .unavailable {
            notice = nil
        }
        await loadDetails(member, requestID: requestID)
    }

    func clearIdentity() {
        revision += 1
        reminderUnavailable = false
        details = nil
        identity = nil
        session = nil
        workspacePlan = .unavailable
        notice = nil
        packages = [:]
        trials = [:]
    }

    func signOut() async {
        clearIdentity()
        guard isConfigured else { return }
        _ = try? await Purchases.shared.logOut()
    }
}

enum Post0TrialReminder {
    static func fireDate(expiration: Date, now: Date = .now, calendar: Calendar = .autoupdatingCurrent) -> Date? {
        // Leave an hour of margin before the 24-hour cancellation window.
        let deadline = expiration.addingTimeInterval(-24 * 3600)
        let latest = deadline.addingTimeInterval(-3600)
        guard let morning = calendar.date(bySettingHour: 10, minute: 0, second: 0, of: latest),
              let target = morning <= latest ? morning : calendar.date(byAdding: .day, value: -1, to: morning)
        else { return nil }
        if target > now { return target }
        return now < deadline.addingTimeInterval(-15 * 60) ? now.addingTimeInterval(60) : nil
    }

    static func identifier(for user: BillingIdentity) -> String {
        let scope = Data("\(user.memberID)|\(user.workspaceID)".utf8)
        return "post0.trial." + SHA256.hash(data: scope).map { String(format: "%02x", $0) }.joined()
    }

    static func expiration(in info: CustomerInfo) -> Date? {
        guard let pro = info.entitlements["pro"], pro.isActive, pro.store == .appStore,
              pro.periodType == .trial, pro.willRenew, pro.ownershipType != .familyShared else { return nil }
        return pro.expirationDate
    }

    static func schedule(expiration: Date, for user: BillingIdentity) async -> Bool {
        let center = UNUserNotificationCenter.current()
        do {
            guard try await center.requestAuthorization(options: [.alert, .sound]),
                  let date = fireDate(expiration: expiration) else { return false }
            let content = UNMutableNotificationContent()
            content.title = "Your Post0 Pro trial ends soon"
            content.body = "Your plan renews on \(expiration.formatted(date: .abbreviated, time: .shortened)). Manage it in App Store subscriptions."
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, date.timeIntervalSinceNow), repeats: false)
            try await center.add(UNNotificationRequest(identifier: identifier(for: user), content: content, trigger: trigger))
            return true
        } catch {
            return false
        }
    }
}
