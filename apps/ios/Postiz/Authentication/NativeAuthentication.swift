import AuthenticationServices
import CryptoKit
import Foundation
import GoogleSignIn
import Security
import UIKit

enum NativeIdentityProvider: String, Encodable {
    case apple = "APPLE"
    case google = "GOOGLE"
}

enum NativeAuthenticationError: Error {
    case incompleteAppleCredential
    case missingGooglePresenter
    case missingGoogleIdentityToken
    case rejected
}

struct AppleSignInNonce: Equatable {
    let raw: String
    let hashed: String

    static func generate() throws -> AppleSignInNonce {
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        guard status == errSecSuccess else { throw NativeAuthenticationError.rejected }
        let raw = Data(bytes).base64EncodedString()
        let digest = SHA256.hash(data: Data(raw.utf8))
        let hashed = digest.map { String(format: "%02x", $0) }.joined()
        return AppleSignInNonce(raw: raw, hashed: hashed)
    }
}

@MainActor
final class NativeAuthenticator {
    private let session: PostizSession
    private var pendingAppleNonce: String?

    init(session: PostizSession) {
        self.session = session
    }

    func prepareAppleRequest(_ request: ASAuthorizationAppleIDRequest) throws {
        let nonce = try AppleSignInNonce.generate()
        pendingAppleNonce = nonce.raw
        request.requestedScopes = [.email, .fullName]
        request.nonce = nonce.hashed
    }

    func completeAppleSignIn(_ result: Result<ASAuthorization, any Error>) async throws -> Bool {
        defer { pendingAppleNonce = nil }
        if case let .failure(error) = result,
           (error as? ASAuthorizationError)?.code == .canceled {
            return false
        }
        guard case let .success(authorization) = result,
              let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let identityToken = String(data: tokenData, encoding: .utf8),
              let nonce = pendingAppleNonce else {
            throw NativeAuthenticationError.incompleteAppleCredential
        }
        try await exchange(provider: .apple, identityToken: identityToken, nonce: nonce)
        return true
    }

    func continueWithGoogle() async throws -> Bool {
        guard let presenter = Self.presentingViewController else {
            throw NativeAuthenticationError.missingGooglePresenter
        }
        do {
            let result = try await GIDSignIn.sharedInstance.signIn(withPresenting: presenter)
            guard let identityToken = result.user.idToken?.tokenString else {
                throw NativeAuthenticationError.missingGoogleIdentityToken
            }
            try await exchange(provider: .google, identityToken: identityToken)
            return true
        } catch let error as NSError
            where error.domain == kGIDSignInErrorDomain &&
                error.code == GIDSignInError.canceled.rawValue {
            return false
        }
    }

    func handleGoogleCallback(_ url: URL) -> Bool {
        GIDSignIn.sharedInstance.handle(url)
    }

    func signOutGoogle() {
        GIDSignIn.sharedInstance.signOut()
    }

    private func exchange(provider: NativeIdentityProvider, identityToken: String, nonce: String? = nil) async throws {
        struct Body: Encodable {
            let provider: NativeIdentityProvider
            let identityToken: String
            let nonce: String?
        }
        var request = URLRequest(url: session.configuration.apiURL(path: "auth/native"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(Body(provider: provider, identityToken: identityToken, nonce: nonce))
        let (_, response) = try await session.send(request)
        guard response.statusCode == 200 || response.statusCode == 201 else {
            throw NativeAuthenticationError.rejected
        }
        try await session.restore()
    }

    private static var presentingViewController: UIViewController? {
        let window = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap(\.windows)
            .first(where: \.isKeyWindow)
        return topViewController(from: window?.rootViewController)
    }

    private static func topViewController(from viewController: UIViewController?) -> UIViewController? {
        if let presented = viewController?.presentedViewController {
            return topViewController(from: presented)
        }
        if let navigation = viewController as? UINavigationController {
            return topViewController(from: navigation.visibleViewController)
        }
        if let tabs = viewController as? UITabBarController {
            return topViewController(from: tabs.selectedViewController)
        }
        return viewController
    }
}
