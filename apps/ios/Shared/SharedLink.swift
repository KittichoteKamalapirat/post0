import Foundation
import UniformTypeIdentifiers

/// Finds the video link Post0 can save inside whatever a person shared or pasted.
enum SharedLink {
    private static let savableDomains: [(domain: String, provider: Provider)] = [
        ("instagram.com", .instagram), ("tiktok.com", .tiktok), ("youtube.com", .youtube), ("youtu.be", .youtube)
    ]

    static func savableURL(in text: String) -> URL? {
        guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return nil }
        let range = NSRange(text.startIndex..., in: text)
        for match in detector.matches(in: text, range: range) {
            guard let url = match.url, let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
                  let scheme = components.scheme?.lowercased(), scheme == "http" || scheme == "https",
                  provider(host: components.host) != nil else { continue }
            var secure = components
            secure.scheme = "https"
            return secure.url
        }
        return nil
    }

    /// The platform a link belongs to, from its host alone.
    static func provider(of url: URL) -> Provider? {
        provider(host: url.host)
    }

    private static func provider(host: String?) -> Provider? {
        guard let host = host?.lowercased() else { return nil }
        return savableDomains.first { host == $0.domain || host.hasSuffix("." + $0.domain) }?.provider
    }

    /// The savable link in what another app shared. An explicit web link wins over text that mentions one.
    static func load(from providers: [NSItemProvider]) async -> URL? {
        for type in [UTType.url, .plainText] {
            for provider in providers where provider.hasItemConformingToTypeIdentifier(type.identifier) {
                if let text = await string(from: provider, conformingTo: type), let url = savableURL(in: text) { return url }
            }
        }
        return nil
    }

    private static func string(from provider: NSItemProvider, conformingTo type: UTType) async -> String? {
        for identifier in provider.registeredTypeIdentifiers where UTType(identifier)?.conforms(to: type) == true {
            let value: String? = await withCheckedContinuation { continuation in
                provider.loadItem(forTypeIdentifier: identifier, options: nil) { item, _ in
                    continuation.resume(returning: text(from: item))
                }
            }
            if let value { return value }
        }
        return nil
    }

    nonisolated private static func text(from item: NSSecureCoding?) -> String? {
        switch item {
        case let url as URL: url.absoluteString
        case let string as String: string
        case let data as Data: String(data: data, encoding: .utf8)
        default: nil
        }
    }
}
