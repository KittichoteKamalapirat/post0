import SwiftUI

struct GoogleSignInControl: View {
    @ScaledMetric(relativeTo: .body) private var minimumHeight = 50.0

    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image("GoogleSignInMark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 20, height: 20)
                    .accessibilityHidden(true)
                Text("Sign in with Google")
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .buttonStyle(SignInCapsuleButtonStyle(minimumHeight: minimumHeight))
        .accessibilityLabel("Sign in with Google")
    }
}

/// Google's outlined capsule, shared with the email button beside it.
struct SignInCapsuleButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled
    let minimumHeight: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.medium))
            .multilineTextAlignment(.center)
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: minimumHeight)
            .foregroundStyle(Color(red: 31 / 255, green: 31 / 255, blue: 31 / 255))
            .background(Post0Design.card, in: .capsule)
            .overlay {
                Capsule().strokeBorder(Color(red: 116 / 255, green: 119 / 255, blue: 117 / 255))
            }
            .opacity(isEnabled ? (configuration.isPressed ? 0.72 : 1) : 0.55)
            .contentShape(Capsule())
    }
}
