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
                Capsule()
                    .fill(Color(uiColor: .secondarySystemBackground))
            }
            .overlay {
                Capsule()
                    .strokeBorder(Color(uiColor: .separator), lineWidth: 1)
            }
            .opacity(isEnabled ? (configuration.isPressed ? 0.72 : 1) : 0.45)
            .contentShape(Capsule())
    }
}

struct EmailSignInScreen: View {
    @ObservedObject var model: AppModel
    @State private var email = ""
    @State private var password = ""
    @State private var message: String?
    @FocusState private var focusedField: Field?

    private enum Field { case email, password }

    private var canSubmit: Bool {
        !model.isLoading && email.contains("@") && password.count >= 3
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Sign in with email")
                    .font(.system(size: 32, weight: .bold, design: .rounded))
                    .tracking(-1)
                    .foregroundStyle(.primary)
                    .padding(.top, 8)
                    .padding(.bottom, 24)

                VStack(spacing: 0) {
                    TextField("Email", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.next)
                        .focused($focusedField, equals: .email)
                        .onSubmit { focusedField = .password }
                        .padding(.horizontal, 16)
                        .frame(minHeight: Post0Design.actionHeight)
                        .accessibilityIdentifier("emailSignInEmailField")
                    Divider().overlay(Post0Design.border)
                    SecureField("Password", text: $password)
                        .textContentType(.password)
                        .submitLabel(.go)
                        .focused($focusedField, equals: .password)
                        .onSubmit(submit)
                        .padding(.horizontal, 16)
                        .frame(minHeight: Post0Design.actionHeight)
                        .accessibilityIdentifier("emailSignInPasswordField")
                }
                .background(Post0Design.card, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Post0Design.border, lineWidth: 1))

                if let message {
                    Text(message)
                        .font(.footnote)
                        .foregroundStyle(Post0Design.failure)
                        .padding(.top, 10)
                        .accessibilityIdentifier("emailSignInMessage")
                }

                Button(action: submit) {
                    ZStack {
                        if model.isLoading { ProgressView().tint(Post0Design.actionText) } else { Text("Sign in") }
                    }
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Post0Design.actionText)
                    .frame(maxWidth: .infinity, minHeight: Post0Design.actionHeight)
                    .background(Post0Design.actionFill, in: Capsule())
                    .opacity(canSubmit || model.isLoading ? 1 : 0.4)
                }
                .disabled(!canSubmit)
                .padding(.top, 20)
                .accessibilityIdentifier("emailSignInSubmitButton")

                Button("Forgot password or new here? Continue on the web") { model.beginWebSignIn() }
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(Post0Design.muted)
                    .frame(maxWidth: .infinity)
                    .padding(.top, 18)
                    .disabled(model.isLoading)
                    .accessibilityIdentifier("emailSignInWebButton")
            }
            .frame(maxWidth: 420)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 28)
            .padding(.bottom, 32)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Post0Design.canvas.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(model.isLoading)
        .onAppear { focusedField = .email }
    }

    private func submit() {
        guard canSubmit else { return }
        message = nil
        let email = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let password = password
        Task { message = await model.signInWithEmail(email: email, password: password) }
    }
}
