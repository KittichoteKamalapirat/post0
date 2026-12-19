# Native iOS architecture

## Problem

The app must provide a native SwiftUI flow for Post0 authentication, account connection, one MP4 video, one shared text value, required provider settings, immediate publication, and per-account results. Post0 already owns provider tokens, OAuth state, publishing workflows, and provider-specific settings UI. The iOS app must reuse those boundaries without receiving platform credentials or duplicating changing TikTok rules.

## Caller view

SwiftUI edits a draft and sends one immutable snapshot to the publishing boundary. The view never constructs Post0 JSON, synchronizes cookies, handles provider tokens, or interprets arbitrary settings dictionaries.

```swift
let services = AppServices.live(configuration: configuration)
let model = ComposerModel(services: services)

Post0RootView(model: model)
    .task { await model.restoreSession() }
    .onOpenURL { url in Task { await model.receiveCallback(url) } }
```

The composer selects one app-owned `LocalVideo`, edits one `PostText`, selects connected accounts, and obtains a typed `ProviderConfiguration` for each destination. `PublishingClient` uploads once, submits each destination separately, and emits publication events.

## Domain shape

- `AccountID`, `PostID`, and `VideoID` prevent accidental identifier mixing.
- `ConnectedAccount` contains safe account identity, provider, display data, and availability.
- `LocalVideo` contains an app-owned file URL and validated metadata.
- `PostText` owns shared text validation and derived YouTube title generation.
- `ProviderConfiguration` has one case for each native provider in the platform mapping below.
- `Destination` can exist only when an account and configuration use the same provider.
- `DraftPost` is an immutable snapshot with one video, one text value, and at least one unique destination.
- `PublishState` is a state machine. It distinguishes uploading, submitting, accepted, processing, published, failed, cancelled, and outcome unknown.

Transport response types and provider settings JSON remain private to their adapters.

## Module ownership

```text
apps/ios/Post0/
  App/            composition, configuration, URL routing, root navigation
  Domain/         value types, validation, mappings, publication reducer
  Session/        cookie ownership, login, WebKit presentation, callback policy
  Publishing/     Post0 DTOs, upload, submission, safe status reconciliation
  Video/          PhotosPicker import, file ownership, AVFoundation inspection
  Composer/       observable model and SwiftUI screens
  Resources/      configuration and localizable strings
apps/ios/Post0Tests/
apps/ios/Post0UITests/
apps/ios/Post0Widgets/        WidgetKit extension: timelines and views only
apps/ios/Post0WidgetsTests/   renders every widget state to images and checks them
apps/ios/Packages/Post0Today/ the one module that decides what the widgets show
apps/ios/scripts/
```

The app folders remain in one app target. `Post0Today` is a local package because two targets consume it, the app and the widget extension.

## Home Screen widgets

`Post0Today` takes a snapshot, a date and a calendar, and returns what to show plus the moments the answer changes. `TodayPlan` picks the day (today leads, tomorrow only after today is done or after 18:00 when today is empty, a failed note stays until midnight). `TodayLayout` fits rows to each widget family. `TodayLink` builds and parses the `post0://today/post/<id>` and `post0://today/day/YYYY-MM-DD` taps that `AppModel.handleOpenURL` routes. The widget views draw that answer and decide nothing.

The app writes the snapshot to the app group `group.com.kittishane.post0`, in `Today/snapshot.json` with downscaled 480 px thumbnails under `Today/Thumbnails/`. `TodayWidgetSync` does this whenever history loads or changes and when the app goes to the background, then reloads the timelines. Signing out, an expired session, switching workspace and deleting the account clear the snapshot and thumbnails. The snapshot holds post titles, times, channel IDs, platforms, state and thumbnails for the whole loaded calendar, and the moment that calendar ends. After that moment the widgets ask to open Post0 instead of saying nothing is scheduled. It holds no cookie, token or credential.

A widget row is one post with all its channels, while the app's Posts list and calendar show one card per channel. The server sends no group key, so a post is grouped by the same publish time to the second and the same title, and one channel never joins a group twice.

A post whose time passed is not proof it was published. The widget shows the check only for a post the server reported as published, and shows a neutral state until the app next loads history.

The widget does not refresh on its own. The session cookie lives in the app's `WKWebsiteDataStore`. The share extension reads a copy from the Keychain because it has to save. The widgets only show posts, so they do not join that Keychain group, and no narrow read-only endpoint exists for them. The trade is that confirmation arrives when the app next opens or goes to the background. A future read-only widget token would change this.

`Post0.xcodeproj` is generated. Run `ruby apps/ios/scripts/generate-xcodeproj.rb` after adding or removing a source file. Provisioning the extensions needs the App Group `group.com.kittishane.post0` and the App IDs `com.kittishane.post0`, `com.kittishane.post0.widgets` and `com.kittishane.post0.share` with that capability in the Apple Developer account.

## Inspiration and the share extension

`Shared/` is compiled into both the app and `Post0Share`: the API client, the link rules, `ShareModel` (everything the share sheet decides) and the files both sides use. The widgets take only `Post0Design.swift` from it. The backend side is in `docs/architecture/inspiration.md`.

The app is the only owner of the session. It copies the cookies to a Keychain access group (`com.kittishane.post0.shared`) that the extension can read, and removes them on sign-out, on expiry and on the first start of a new install, because the Keychain outlives a deleted app. While the workspace is changing the copy names no workspace, so the extension offers no channels of the old one.

The app group `group.com.kittishane.post0` holds nothing secret: the workspace's channels, and an outbox with the saves made without a connection. The app sends the outbox once it has loaded the channels of the same member and workspace. A save the server refuses leaves the outbox and the person is told why; any other failure is tried again. A note or channel chosen without seeing that the video was already saved is added to the first save, it never replaces it.

Edits to one video are sent one after another, and only the last answer is shown.

## Session and OAuth

A persistent `WKWebsiteDataStore` is the single durable cookie owner. Native requests use a controlled session adapter that reads applicable Post0 cookies through `WKHTTPCookieStore` and applies response cookie changes before the next authenticated exchange. Cookies and JWTs never enter URLs, JavaScript globals, logs, `UserDefaults`, or domain state.

Post0 signs users in natively with Sign in with Apple or Google Sign-In. The app sends only the provider identity token (and Apple's one-use nonce) to `POST /auth/native`; the backend verifies issuer, signature, audience, expiry, and nonce before issuing the same HttpOnly Post0 session cookie used by the web app. Email login remains available in a trusted first-party WebView as a fallback. Account connection opens provider authorization in `ASWebAuthenticationSession` and returns through `post0://integrations`; the callback only prompts an authoritative account refresh.

A one-use PKCE mobile session exchange remains a fallback if future external Post0 sign-in cannot reuse the cookie-backed flow. It is not part of the first implementation.

## Provider settings

SwiftUI owns the MVP settings forms and maps them into typed `ProviderConfiguration` values. YouTube shows the derived title as read-only. Before any upload, the publishing client calls the authenticated TikTok `creatorInfo` function and verifies current posting eligibility, privacy options, disabled interactions, and maximum video duration. Validation fails closed when live permissions cannot be verified.

The existing `/provider/:provider` bridge remains available for future settings that change too quickly for a native release. It receives uploaded media in both the preview and integration contexts so TikTok detects video settings correctly. Its first-party WebView uses the shared cookie store and never accepts credentials in a URL.

## Upload and publication

The video importer copies the PhotosPicker file into app-owned storage and validates its MP4 container, video track, size, duration, and dimensions. The uploader builds multipart data in a temporary file and uses `URLSession.uploadTask(with:fromFile:)`. It never loads the whole video into `Data`.

The server currently buffers the uploaded file. The client therefore enforces a conservative size limit until a real backend capacity test proves a higher limit or a direct multipart storage path replaces the buffered endpoint.

The uploader reuses one successful media receipt across all selected destinations. It submits one destination per request. A successful `POST /posts` response means Post0 accepted the workflow. It does not mean that the provider published the video.

The app reconciles known post IDs through the safe, date-bounded calendar response. Each accepted ID is stored immediately and keyed by post ID, so interrupted batches and multiple unresolved posts for one account survive relaunch. Foreground activation and an explicit refresh action retry slow publications. Records remain unresolved when an integration is temporarily absent. It must not call the detailed post response because that response currently includes the full integration relation and may expose provider credentials. If calendar reconciliation proves insufficient, the backend must add an organization-scoped status projection containing only post ID, integration ID, state, a safe result URL, and a sanitized failure category.

A network interruption after dispatch produces `outcomeUnknown`. The app does not automatically resubmit because the current endpoint has no idempotency contract. Cancellation after acceptance stops observation only. It does not cancel the backend workflow.

## Platform mapping

| Provider | Shared text | Settings |
| --- | --- | --- |
| Instagram | Caption | Encode an ordinary video post with `post_type: post`; the provider publishes the MP4 as a Reel. |
| TikTok | Video title and caption | Require native direct-post privacy, interaction, and disclosure settings, then validate them against live creator permissions before upload. |
| YouTube | Description | Use the supplied title or derive one from the caption. Collect visibility and made-for-kids settings. |
| Facebook Pages | Caption | Send a standard post to the connected Page. |
| Threads | Post text | Use the default reply settings. |
| LinkedIn | Post text | Send images with carousel mode off. |
| X | Post text | Allow everyone to reply. |

The iPhone composer supports a single image or a video per Pin. Select a board for each Pinterest account. The optional Pin title and link are shared across selected Pinterest accounts. For video Pins the app uploads a JPEG of the first frame and attaches it only to Pinterest destinations. The batch API checks ownership of both files.

The backend supplies the provider discriminator from the authenticated integration. The app does not send a guessed `__type` value.

## Verification

Tests must cover domain construction, Unicode title derivation, provider mapping, malformed responses, cookie scope and expiry, logout during an in-flight request, bridge readiness, file upload cancellation, partial destination acceptance, uncertain submission, queued-to-published transitions, relaunch reconciliation, VoiceOver labels, Dynamic Type, and clear disabled-submit reasons.

The build and test command must distinguish VERIFIED, NOT VERIFIED, and INCONCLUSIVE. Missing simulator service, credentials, or external accounts never counts as a pass.

### Native sign-in artifact guard

The earlier installed app completed Google's browser flow but failed before any request reached `POST /auth/native`. The exact incorrect value in that app's processed plist was not captured before replacement. A fresh build from current source completed sign-in, so the evidence supports stale build or configuration drift without identifying one specific plist defect.

`apps/ios/scripts/verify-ios-mvp.sh` now uses a unique DerivedData directory and validates the processed `Post0.app/Info.plist`. It checks the bundle identifier, both Google client identifiers, Google callback scheme, and Post0 endpoints after Xcode resolves build settings. This catches artifact drift but does not prove a live provider sign-in. Live verification must install and launch the just-built app, complete sign-in, and confirm session restoration after relaunch.

## Synthesis decision

The cookie-session design was selected as the base because it fits the existing backend and keeps one owner for session, upload receipts, and publication attempts. The hybrid candidate contributed the required media-context bridge patch, read-only YouTube title, settings invalidation, strict receipt parsing, and explicit server-buffering limit. The native-first candidate contributed the validated `ReadyPost` concept and the optional PKCE session exchange fallback.

The design rejects token-bearing URLs, a client-generated Post0 group as an idempotency key, a public upload-configure-publish pipeline, and polling the credential-bearing detailed post response.
