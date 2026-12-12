import SwiftUI

struct EmailSignInControl: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text("Continue with email")
                .font(.body.weight(.medium))
                .frame(maxWidth: .infinity, minHeight: 50)
        }
        .buttonStyle(EmailSignInButtonStyle())
    }
}

private struct EmailSignInButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(.primary)
            .background {
                RoundedRectangle(cornerRadius: 4, style: .continuous)
                    .fill(Post0Design.card)
            }
            .overlay {
                RoundedRectangle(cornerRadius: 4, style: .continuous)
                    .strokeBorder(Post0Design.border, lineWidth: 1)
            }
            .opacity(isEnabled ? (configuration.isPressed ? 0.72 : 1) : 0.45)
            .contentShape(Rectangle())
    }
}
