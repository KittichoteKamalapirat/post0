import CryptoKit
import XCTest
@testable import Postiz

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
}
