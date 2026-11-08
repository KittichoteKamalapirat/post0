import SwiftUI

struct GoogleSignInControl: View {
    @Environment(\.colorScheme) private var colorScheme

    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Text("Continue with Google")
                    .font(.system(size: 14, weight: .medium))

                HStack {
                    ZStack {
                        RoundedRectangle(cornerRadius: 2, style: .continuous)
                            .fill(.white)
                            .frame(width: 24, height: 24)
                        Image("GoogleG")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 20, height: 20)
                    }
                    Spacer()
                }
                .padding(.horizontal, 16)
            }
            .frame(maxWidth: .infinity, minHeight: 50)
        }
        .buttonStyle(GoogleBrandedButtonStyle(theme: theme))
    }

    private var theme: GoogleButtonTheme {
        colorScheme == .dark ? .light : .dark
    }
}

private enum GoogleButtonTheme {
    case light
    case dark

    var background: Color {
        switch self {
        case .light: Color(red: 1, green: 1, blue: 1)
        case .dark: Color(red: 19 / 255, green: 19 / 255, blue: 20 / 255)
        }
    }

    var border: Color {
        switch self {
        case .light: Color(red: 116 / 255, green: 119 / 255, blue: 117 / 255)
        case .dark: Color(red: 142 / 255, green: 145 / 255, blue: 143 / 255)
        }
    }

    var foreground: Color {
        switch self {
        case .light: Color(red: 31 / 255, green: 31 / 255, blue: 31 / 255)
        case .dark: Color(red: 227 / 255, green: 227 / 255, blue: 227 / 255)
        }
    }
}

private struct GoogleBrandedButtonStyle: ButtonStyle {
    let theme: GoogleButtonTheme

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(theme.foreground)
            .background {
                RoundedRectangle(cornerRadius: 4, style: .continuous)
                    .fill(theme.background)
            }
            .overlay {
                RoundedRectangle(cornerRadius: 4, style: .continuous)
                    .strokeBorder(theme.border, lineWidth: 1)
            }
            .opacity(configuration.isPressed ? 0.88 : 1)
            .contentShape(Rectangle())
    }
}
