import Foundation

/// Finds the video link Post0 can save inside whatever a person shared or pasted.
enum SharedLink {
    private static let savableDomains = ["instagram.com", "tiktok.com", "youtube.com", "youtu.be"]

    static func savableURL(in text: String) -> URL? {
        guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return nil }
        let range = NSRange(text.startIndex..., in: text)
        for match in detector.matches(in: text, range: range) {
            guard let url = match.url, let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
                  let scheme = components.scheme?.lowercased(), scheme == "http" || scheme == "https",
                  let host = components.host?.lowercased(),
                  savableDomains.contains(where: { host == $0 || host.hasSuffix("." + $0) }) else { continue }
            var secure = components
            secure.scheme = "https"
            return secure.url
        }
        return nil
    }
}
