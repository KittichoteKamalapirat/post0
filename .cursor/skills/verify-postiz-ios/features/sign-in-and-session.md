# Sign in and restore session

Sign in gives a user access to the native composer through Apple, Google, or the email/web fallback, restores that session on later launches, and removes local session state on sign-out.

## Sub-features

- `session-signed-out` shows the native signed-out shell.
- `session-native-sign-in` exchanges a verified Apple or Google identity token for the Post0 session cookie.
- `session-email-sign-in` opens the trusted Post0 login page as a fallback.
- `session-callback` accepts the exact Postiz authentication callback.
- `session-restore` returns an authenticated user to the composer.
- `session-expired` asks the user to sign in again without exposing private data.
- `session-sign-out` clears the session, draft video, accounts, and pending-status display.

## How to get to it (user POV)

- Launch Postiz without a valid session.
- Choose `Continue with Apple`, `Sign in with Google`, or `Sign in with email`.
- Complete the selected provider flow. For email, complete login in the presented Post0 page and choose `Continue` if needed.
- Choose `Sign out` from the authenticated composer toolbar.

## Driving it with Postiz iOS harness

Preconditions:

- Doctor passes.
- Use the deterministic fixture for the signed-out shell.
- Use a dedicated Postiz test account for live login, restoration, expiry, and sign-out.
- Build into a new DerivedData directory, then record the source revision, absolute `.app` path, bundle identifier, marketing version, and build number.

- **Signed-out shell.** Run `.cursor/skills/verify-postiz-ios/scripts/verify.sh signed-out`. The `Publish your video` title and disabled Apple, Google, and email sign-in controls appear in the fixture result.
- **Install the live artifact.** Install the `.app` from the recorded path. Launch that installed artifact without fixture arguments. Do not reuse an app already installed on the Simulator or device.
- **Open live sign-in.** Choose Apple or Google to see the native provider flow; choose email to see the trusted Post0 login page.
- **Complete Google sign-in.** Authenticate with Google and confirm the native composer appears. For email, complete `post0://auth/callback` and confirm the sheet closes before the composer appears.
- **Restore.** Terminate the just-installed app and relaunch it without signing out. The composer returns after session restoration.
- **Sign out.** Choose `Sign out`. The signed-out shell appears, connected accounts disappear, and a relaunch remains signed out.
- **Proof.** Retain the signed-out result bundle. For live checks, record the source revision and app path/build identity with the signed-out screen, the authenticated native composer, and the restored composer after relaunch. Do not show credentials.

## Gotchas

- The fixture intentionally disables its sign-in button. It proves presentation only, not authentication.
- The automated verifier validates the resolved app configuration. It does not install the live artifact or prove Google sign-in and session restoration.
- Only exact callback routes are accepted. Similar paths, query-bearing callbacks, and foreign schemes must fail closed.
- Postiz cookies are the session owner. Do not inject JWTs or cookies through URLs or launch arguments.
- A live test needs local client identifiers, secrets, redirect configuration, and an approved test account.
