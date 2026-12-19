import Foundation

enum Provider: String, CaseIterable, Hashable, Sendable, Codable {
    case instagram
    case tiktok
    case youtube
    case facebook
    case threads
    case linkedin
    case x
    case pinterest

    var integrationIdentifier: String {
        self == .instagram ? "instagram-standalone" : rawValue
    }

    init?(integrationIdentifier: String) {
        if integrationIdentifier == "instagram-standalone" {
            self = .instagram
        } else if let provider = Provider(rawValue: integrationIdentifier) {
            self = provider
        } else {
            return nil
        }
    }

    var displayName: String {
        switch self {
        case .instagram: "Instagram"
        case .tiktok: "TikTok"
        case .youtube: "YouTube"
        case .facebook: "Facebook"
        case .threads: "Threads"
        case .linkedin: "LinkedIn"
        case .pinterest: "Pinterest"
        case .x: "X"
        }
    }

    var badgeAssetName: String {
        switch self {
        case .instagram: "PlatformInstagram"
        case .tiktok: "PlatformTikTok"
        case .youtube, .facebook, .threads, .linkedin, .x, .pinterest: "Source\(displayName)"
        }
    }
}
