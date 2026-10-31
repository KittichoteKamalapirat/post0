# Native iOS architecture

## Problem

The app must provide a native SwiftUI flow for Postiz authentication, account connection, one MP4 video, one shared text value, required provider settings, immediate publication, and per-account results. Postiz already owns provider tokens, OAuth state, publishing workflows, and provider-specific settings UI. The iOS app must reuse those boundaries without receiving platform credentials or duplicating changing TikTok rules.

## Caller view

SwiftUI edits a draft and sends one immutable snapshot to the publishing boundary. The view never constructs Postiz JSON, synchronizes cookies, handles provider tokens, or interprets arbitrary settings dictionaries.

```swift
let services = AppServices.live(configuration: configuration)
let model = ComposerModel(services: services)

PostizRootView(model: model)
    .task { await model.restoreSession() }
    .onOpenURL { url in Task { await model.receiveCallback(url) } }
```

The composer selects one app-owned `LocalVideo`, edits one `PostText`, selects connected accounts, and obtains a typed `ProviderConfiguration` for each destination. `PublishingClient` uploads once, submits each destination separately, and emits publication events.

## Domain shape

- `AccountID`, `PostID`, and `VideoID` prevent accidental identifier mixing.
- `ConnectedAccount` contains safe account identity, provider, display data, and availability.
- `LocalVideo` contains an app-owned file URL and validated metadata.
- `PostText` owns shared text validation and derived YouTube title generation.
- `ProviderConfiguration` is an enum with Instagram, TikTok, and YouTube values.
- `Destination` can exist only when an account and configuration use the same provider.
- `DraftPost` is an immutable snapshot with one video, one text value, and at least one unique destination.
- `PublishState` is a state machine. It distinguishes uploading, submitting, accepted, processing, published, failed, cancelled, and outcome unknown.
- `PublicationSnapshot` is an immutable, bounded organization-history view. Its rows contain only safe display fields and explicit pending, processing, published, failed, or unknown status.

Transport response types and provider settings JSON remain private to their adapters.

## Module ownership

```text
apps/ios/Postiz/
  App/            composition, configuration, URL routing, root navigation
  Domain/         value types, validation, mappings, publication reducer
  Session/        cookie ownership, login, WebKit presentation, callback policy
  Publishing/     Postiz DTOs, upload, submission, safe status reconciliation
  Video/          PhotosPicker import, file ownership, AVFoundation inspection
  Composer/       observable model and SwiftUI screens
  Resources/      configuration and localizable strings
apps/ios/PostizTests/
apps/ios/PostizUITests/
apps/ios/scripts/
```

These folders remain in one app target. A package split is not justified until another target consumes a boundary.

## Session and OAuth

A persistent `WKWebsiteDataStore` is the single durable cookie owner. Native requests use a controlled session adapter that reads applicable Postiz cookies through `WKHTTPCookieStore` and applies response cookie changes before the next authenticated exchange. Cookies and JWTs never enter URLs, JavaScript globals, logs, `UserDefaults`, or domain state.

Post0 signs users in natively with Sign in with Apple or Google Sign-In. The app sends only the provider identity token (and Apple's one-use nonce) to `POST /auth/native`; the backend verifies issuer, signature, audience, expiry, and nonce before issuing the same HttpOnly Post0 session cookie used by the web app. Email login remains available in a trusted first-party WebView as a fallback. Account connection opens provider authorization in `ASWebAuthenticationSession` and returns through `post0://integrations`; the callback only prompts an authoritative account refresh.

A one-use PKCE mobile session exchange remains a fallback if future external Postiz sign-in cannot reuse the cookie-backed flow. It is not part of the first implementation.

## Provider settings

SwiftUI owns the MVP settings forms and maps them into typed `ProviderConfiguration` values. YouTube shows the derived title as read-only. Before any upload, the publishing client calls the authenticated TikTok `creatorInfo` function and verifies current posting eligibility, privacy options, disabled interactions, and maximum video duration. Validation fails closed when live permissions cannot be verified.

The existing `/provider/:provider` bridge remains available for future settings that change too quickly for a native release. It receives uploaded media in both the preview and integration contexts so TikTok detects video settings correctly. Its first-party WebView uses the shared cookie store and never accepts credentials in a URL.

## Upload and publication

The video importer copies the PhotosPicker file into app-owned storage and validates its MP4 container, video track, size, duration, and dimensions. The uploader builds multipart data in a temporary file and uses `URLSession.uploadTask(with:fromFile:)`. It never loads the whole video into `Data`.

The server currently buffers the uploaded file. The client therefore enforces a conservative size limit until a real backend capacity test proves a higher limit or a direct multipart storage path replaces the buffered endpoint.

The uploader reuses one successful media receipt across all selected destinations. It submits one destination per request. A successful `POST /posts` response means Postiz accepted the workflow. It does not mean that the provider published the video.

The app reconciles known post IDs through the safe, date-bounded calendar response. Each accepted ID is stored immediately and keyed by post ID, so interrupted batches and multiple unresolved posts for one account survive relaunch. Foreground activation and an explicit refresh action retry slow publications. Records remain unresolved when an integration is temporarily absent. It must not call the detailed post response because that response currently includes the full integration relation and may expose provider credentials. If calendar reconciliation proves insufficient, the backend must add an organization-scoped status projection containing only post ID, integration ID, state, a safe result URL, and a sanitized failure category.

A network interruption after dispatch produces `outcomeUnknown`. The app does not automatically resubmit because the current endpoint has no idempotency contract. Cancellation after acceptance stops observation only. It does not cancel the backend workflow.

## Publication history home

The authenticated root is an organization-wide publication history. Settings remains in the navigation toolbar. `New post` lives in the content header and pushes the existing composer, so returning from the composer preserves the current history snapshot and scroll context.

`PublishingClient.history(in:)` owns the calendar wire format and returns a typed `PublicationSnapshot`. The first release requests a fixed window from 30 days before to 30 days after refresh time. This is a bounded recent view, not pagination or an all-time archive. The client filters out drafts and out-of-window projections, sorts deterministically, and preserves valid rows when malformed siblings can be safely omitted. The view keeps the last good snapshot visible during refresh and after a refresh failure.

Each backend post is one destination row. `QUEUE` means scheduled when its publish time is in the future and processing when due or past. Unknown server states stay unknown. The calendar endpoint expands recurring posts into projected dates, so the client collapses projections by post ID and marks their occurrence outcome unknown. It never presents those projections as independently confirmed provider publications.

The history projection supplies publish time, not creation time, and the UI labels it accordingly. Post content and channel names are sanitized and length-bounded before entering domain state. Account pictures use only safe HTTPS URLs, approved local HTTP URLs, or relative URLs resolved against the configured frontend origin. The pending-publication store remains a scoped ledger for accepted IDs awaiting reconciliation; it is not used as history storage.

## Platform mapping

| Provider | Shared text | Settings |
| --- | --- | --- |
| Instagram | Caption | Encode an ordinary video post with `post_type: post`; the provider publishes the MP4 as a Reel. |
| TikTok | Video title and caption | Require native direct-post privacy, interaction, and disclosure settings, then validate them against live creator permissions before upload. |
| YouTube | Description | Derive a 2 to 100 character title from the first non-empty line and collect visibility and made-for-kids settings. |

The backend supplies the provider discriminator from the authenticated integration. The app does not send a guessed `__type` value. First comments, scheduling, TikTok upload-only mode, thumbnails, collaborators, and YouTube tags are outside the first release.

## Verification

Tests must cover domain construction, Unicode title derivation, provider mapping, malformed responses, cookie scope and expiry, logout during an in-flight request, bridge readiness, file upload cancellation, partial destination acceptance, uncertain submission, queued-to-published transitions, relaunch reconciliation, VoiceOver labels, Dynamic Type, and clear disabled-submit reasons.

The build and test command must distinguish VERIFIED, NOT VERIFIED, and INCONCLUSIVE. Missing simulator service, credentials, or external accounts never counts as a pass.

### Native sign-in artifact guard

The earlier installed app completed Google's browser flow but failed before any request reached `POST /auth/native`. The exact incorrect value in that app's processed plist was not captured before replacement. A fresh build from current source completed sign-in, so the evidence supports stale build or configuration drift without identifying one specific plist defect.

`apps/ios/scripts/verify-ios-mvp.sh` now uses a unique DerivedData directory and validates the processed `Post0.app/Info.plist`. It checks the bundle identifier, both Google client identifiers, Google callback scheme, and Post0 endpoints after Xcode resolves build settings. This catches artifact drift but does not prove a live provider sign-in. Live verification must install and launch the just-built app, complete sign-in, and confirm session restoration after relaunch.

## Synthesis decision

The cookie-session design was selected as the base because it fits the existing backend and keeps one owner for session, upload receipts, and publication attempts. The hybrid candidate contributed the required media-context bridge patch, read-only YouTube title, settings invalidation, strict receipt parsing, and explicit server-buffering limit. The native-first candidate contributed the validated `ReadyPost` concept and the optional PKCE session exchange fallback.

The design rejects token-bearing URLs, a client-generated Postiz group as an idempotency key, a public upload-configure-publish pipeline, and polling the credential-bearing detailed post response.
