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

struct EmailSignInSheet: View {
    @ObservedObject var model: AppModel
    /// Shown as "Don't have an account? Get started"; nil hides it.
    var onGetStarted: (() -> Void)?
    @Environment(\.openURL) private var openURL
    @State private var email = ""
    @State private var password = ""
    @State private var message: String?
    @State private var showsPassword = false
    @FocusState private var focusedField: Field?

    private enum Field { case email, password }

    private var canSubmit: Bool {
        !model.isLoading && email.contains("@") && password.count >= 3
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Email", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.next)
                        .focused($focusedField, equals: .email)
                        .onSubmit { focusedField = .password }
                        .accessibilityIdentifier("emailSignInEmailField")
                    HStack(spacing: 8) {
                        Group {
                            if showsPassword {
                                TextField("Password", text: $password)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                            } else {
                                SecureField("Password", text: $password)
                            }
                        }
                        .textContentType(.password)
                        .submitLabel(.go)
                        .focused($focusedField, equals: .password)
                        .onSubmit(submit)
                        .accessibilityIdentifier("emailSignInPasswordField")

                        Button {
                            showsPassword.toggle()
                            focusedField = .password
                        } label: {
                            Image(systemName: showsPassword ? "eye.slash" : "eye")
                                .foregroundStyle(.secondary)
                                .frame(width: 32, height: 32)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(showsPassword ? "Hide password" : "Show password")
                        .accessibilityIdentifier("emailSignInPasswordVisibilityButton")
                    }
                } footer: {
                    VStack(alignment: .leading, spacing: 10) {
                        if let message {
                            Text(message)
                                .foregroundStyle(Post0Design.failure)
                                .accessibilityIdentifier("emailSignInMessage")
                        }
                        Button {
                            openURL(model.session.configuration.frontendBaseURL.appendingPathComponent("auth/forgot"))
                        } label: {
                            Text("Forgot your password?").underline()
                        }
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.primary)
                        .disabled(model.isLoading)
                        .accessibilityIdentifier("emailSignInForgotPasswordButton")
                    }
                }

                Section {
                    Button(action: submit) {
                        HStack {
                            Spacer()
                            if model.isLoading { ProgressView() } else { Text("Sign in").fontWeight(.semibold) }
                            Spacer()
                        }
                    }
                    .disabled(!canSubmit)
                    .accessibilityIdentifier("emailSignInSubmitButton")
                }

                if let onGetStarted {
                    Section {
                        HStack(spacing: 4) {
                            Text("Don't have an account?")
                                .foregroundStyle(.secondary)
                            Button("Get started", action: onGetStarted)
                                .fontWeight(.semibold)
                                .foregroundStyle(.primary)
                                .disabled(model.isLoading)
                                .accessibilityIdentifier("emailSignInGetStartedButton")
                        }
                        .font(.footnote)
                        .frame(maxWidth: .infinity)
                        .listRowBackground(Color.clear)
                    }
                }
            }
            .scrollDismissesKeyboard(.immediately)
            .navigationTitle("Sign in with email")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { model.showsEmailSignIn = false }
                        .disabled(model.isLoading)
                }
            }
            .onAppear { focusedField = .email }
        }
        .interactiveDismissDisabled(model.isLoading)
    }

    private func submit() {
        guard canSubmit else { return }
        message = nil
        let email = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let password = password
        Task { message = await model.signInWithEmail(email: email, password: password) }
    }
}
