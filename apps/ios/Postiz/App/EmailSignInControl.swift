import SwiftUI

struct EmailSignInControl: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text("Sign in with email")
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
                    .fill(Color(uiColor: .secondarySystemBackground))
            }
            .overlay {
                RoundedRectangle(cornerRadius: 4, style: .continuous)
                    .strokeBorder(Color(uiColor: .separator), lineWidth: 1)
            }
            .opacity(isEnabled ? (configuration.isPressed ? 0.72 : 1) : 0.45)
            .contentShape(Rectangle())
    }
}
