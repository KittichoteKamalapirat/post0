import SwiftUI

struct GoogleSignInControl: View {
    @Environment(\.isEnabled) private var isEnabled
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
                    .font(.body.weight(.medium))
                    .fixedSize(horizontal: false, vertical: true)
                    .multilineTextAlignment(.center)
            }
            .padding(.horizontal, Post0Design.pagePadding)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: minimumHeight)
            .foregroundStyle(Color(red: 31 / 255, green: 31 / 255, blue: 31 / 255))
            .background(.white, in: .capsule)
            .overlay {
                Capsule().strokeBorder(Color(red: 116 / 255, green: 119 / 255, blue: 117 / 255))
            }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .opacity(isEnabled ? 1 : 0.55)
        .accessibilityLabel("Sign in with Google")
    }
}
