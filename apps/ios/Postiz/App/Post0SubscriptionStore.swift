import Combine
import Foundation
import RevenueCat

enum Post0Plan: String, CaseIterable, Identifiable {
    case weekly, monthly, yearly

    var id: String { rawValue }
    var title: String { rawValue.capitalized }
    var productID: String { "post0_pro_\(rawValue)" }
    var cadence: String { switch self { case .weekly: "week"; case .monthly: "month"; case .yearly: "year" } }
}

struct Post0Trial {
    let value: Int
    let unit: Calendar.Component

    var duration: String {
        let label: String
        switch unit {
        case .day: label = "day"
        case .weekOfYear: label = "week"
        case .month: label = "month"
        case .year: label = "year"
        default: label = "day"
        }
        return "\(value) \(label)\(value == 1 ? "" : "s")"
    }

    var estimatedEnd: Date? { Calendar.autoupdatingCurrent.date(byAdding: unit, value: value, to: .now) }
}

@MainActor
final class Post0SubscriptionStore: ObservableObject {
    @Published private(set) var packages: [Post0Plan: Package] = [:]
    @Published private(set) var trials: [Post0Plan: Post0Trial] = [:]
    @Published private(set) var isLoading = false
    @Published private(set) var isPurchasing = false
    @Published private(set) var isPro = false
    @Published var notice: String?

    static let shared = Post0SubscriptionStore()
    private static var configured = false
    private(set) var isConfigured = false

    private init() {}

    func configure() {
        guard !Self.configured else { isConfigured = true; return }
        guard let key = Bundle.main.object(forInfoDictionaryKey: "Post0RevenueCatAPIKey") as? String,
              key.hasPrefix("appl_"), !key.contains("PLACEHOLDER") else { return }
        Purchases.configure(withAPIKey: key)
        Self.configured = true
        isConfigured = true
    }

    func load() async {
        guard isConfigured, !isLoading else { return }
        isLoading = true
        notice = nil
        defer { isLoading = false }
        do {
            let offerings = try await Purchases.shared.offerings()
            guard let offering = offerings.current ?? offerings.all["default"] else {
                packages = [:]
                trials = [:]
                notice = "Plans are not available yet. You can still publish your first post for free."
                return
            }
            let available = Dictionary(uniqueKeysWithValues: offering.availablePackages.compactMap { package -> (Post0Plan, Package)? in
                guard let plan = Post0Plan.allCases.first(where: { $0.productID == package.storeProduct.productIdentifier }) else { return nil }
                return (plan, package)
            })
            packages = available
            let eligibility = await Purchases.shared.checkTrialOrIntroDiscountEligibility(
                productIdentifiers: available.values.map { $0.storeProduct.productIdentifier }
            )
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
            let info = try await Purchases.shared.customerInfo()
            isPro = info.entitlements["pro"]?.isActive == true
            if available.isEmpty { notice = "Plans are not available yet. You can still publish your first post for free." }
        } catch {
            packages = [:]
            trials = [:]
            notice = "Could not load plans. Check your connection or continue with one free post."
        }
    }

    func purchase(_ plan: Post0Plan) async -> Bool {
        guard let package = packages[plan], !isPurchasing else { return false }
        isPurchasing = true
        notice = nil
        defer { isPurchasing = false }
        do {
            let result = try await Purchases.shared.purchase(package: package)
            guard !result.userCancelled else { return false }
            isPro = result.customerInfo.entitlements["pro"]?.isActive == true
            if !isPro { notice = "Apple completed the purchase, but Pro access is still being confirmed. Try Restore purchases." }
            return isPro
        } catch {
            if (error as NSError).code != ErrorCode.purchaseCancelledError.rawValue {
                notice = error.localizedDescription
            }
            return false
        }
    }

    func restore() async {
        guard isConfigured, !isPurchasing else { return }
        isPurchasing = true
        notice = nil
        defer { isPurchasing = false }
        do {
            let info = try await Purchases.shared.restorePurchases()
            isPro = info.entitlements["pro"]?.isActive == true
            notice = isPro ? "Pro access restored." : "No active Post0 subscription was found for this Apple account."
        } catch {
            notice = "Could not restore purchases. Please try again."
        }
    }

    func identify(userID: String) async {
        guard isConfigured, !userID.isEmpty else { return }
        do {
            let result = try await Purchases.shared.logIn(userID)
            isPro = result.customerInfo.entitlements["pro"]?.isActive == true
        } catch {
            notice = "Could not refresh subscription status."
        }
    }

    func signOut() async {
        guard isConfigured else { return }
        _ = try? await Purchases.shared.logOut()
        isPro = false
        packages = [:]
        trials = [:]
    }
}
