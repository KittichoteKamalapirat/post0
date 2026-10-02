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

- **Signed-out shell.** Run `.cursor/skills/verify-postiz-ios/scripts/verify.sh signed-out`. The `Publish your video` title and disabled Apple, Google, and email sign-in controls appear in the fixture result.
- **Open live sign-in.** Launch without fixture arguments and choose Apple or Google to see the native provider flow; choose email to see the trusted Post0 login page.
- **Complete live sign-in.** Authenticate with Apple or Google and confirm the native composer appears. For email, complete `post0://auth/callback` and confirm the sheet closes before the composer appears.
- **Restore.** Terminate and relaunch the app without signing out. The composer returns after session restoration.
- **Sign out.** Choose `Sign out`. The signed-out shell appears, connected accounts disappear, and a relaunch remains signed out.
- **Proof.** Retain the signed-out result bundle. For live checks, capture the signed-out screen, the authenticated native composer, and the signed-out screen after relaunch without showing credentials.

## Gotchas

- The fixture intentionally disables its sign-in button. It proves presentation only, not authentication.
- Only exact callback routes are accepted. Similar paths, query-bearing callbacks, and foreign schemes must fail closed.
- Postiz cookies are the session owner. Do not inject JWTs or cookies through URLs or launch arguments.
- A live test needs local client identifiers, secrets, redirect configuration, and an approved test account.
