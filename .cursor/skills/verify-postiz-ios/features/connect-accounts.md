# Connect social accounts

Connect accounts lets an authenticated user add Instagram, TikTok, or YouTube through Postiz and returns to a refreshed native account list.

## Sub-features

- `accounts-open` opens the Postiz account connection page.
- `accounts-instagram` connects a Meta-backed Instagram account.
- `accounts-tiktok` connects a TikTok account.
- `accounts-youtube` connects a Google-backed YouTube channel.
- `accounts-refresh` refreshes the native list after the provider callback.
- `accounts-readiness` distinguishes connected, reconnect-required, and unfinished accounts.

## How to get to it (user POV)

- Sign in to Post0.
- Choose `Connect account` from the composer toolbar.
- Pick Instagram, TikTok, or YouTube in the Postiz account page.
- Complete provider authorization and return through the app callback.

## Driving it with Postiz iOS harness

Preconditions:

- Doctor passes.
- A live Postiz test user is signed in.
- The selected provider has approved test credentials, scopes, redirect URLs, and an account safe for testing.

- **Open connector.** Choose `Connect account`. The trusted Postiz provider-add page appears.
- **Authorize provider.** Choose one provider and complete its external authorization session. The browser returns through `post0://integrations`.
- **Observe refresh.** The connector closes and the account appears under its correct provider in `Publish to`.
- **Readiness.** A usable account shows `Connected`. An expired account shows `Reconnect required`; an unfinished account remains disabled with guidance.
- **Provider isolation.** Repeat separately for Instagram, TikTok, and YouTube. Record each as its own result.
- **Proof.** Capture the provider choice, safe callback completion, and refreshed native account row. Redact account identifiers if evidence leaves the local machine.

## Gotchas

- The authenticated fixture proves account grouping and controls, not provider OAuth.
- Provider authorization can open an external authentication session. Do not treat the provider webpage itself as native UI.
- A callback is only a refresh signal. Account truth comes from the authenticated Postiz account list.
- Never save or display provider access tokens in the native app.
