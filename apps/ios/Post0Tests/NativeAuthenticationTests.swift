import CryptoKit
import XCTest
@testable import Post0

final class NativeAuthenticationTests: XCTestCase {
    func testAppleNonceUsesSHA256OfRawValue() throws {
        let nonce = try AppleSignInNonce.generate()
        XCTAssertFalse(nonce.raw.isEmpty)
        let expected = SHA256.hash(data: Data(nonce.raw.utf8))
            .map { String(format: "%02x", $0) }
            .joined()
        XCTAssertEqual(nonce.hashed, expected)
        XCTAssertEqual(nonce.hashed.count, 64)
    }

    func testAppleNonceIsUnique() throws {
        XCTAssertNotEqual(try AppleSignInNonce.generate().raw, try AppleSignInNonce.generate().raw)
    }

    func testEmailSignInMessagesMapBackendRejections() {
        func message(_ status: Int, _ body: String) -> String {
            EmailSignInMessage.forRejection(statusCode: status, body: Data(body.utf8))
        }
        XCTAssertEqual(message(400, "Invalid user name or password"), "Wrong email or password.")
        XCTAssertEqual(message(400, "User is not activated"), "Check your inbox and activate your account first.")
        XCTAssertEqual(message(400, "{\"message\":[\"email must be an email\"]}"), "Enter a valid email and password.")
        XCTAssertEqual(message(400, ""), "Enter a valid email and password.")
        XCTAssertEqual(message(400, "Registration is disabled"), "Registration is disabled")
        XCTAssertEqual(message(429, "ThrottlerException"), "Too many attempts. Wait a few minutes and try again.")
    }
}
