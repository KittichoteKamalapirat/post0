# Native iOS MVP issue plan

> Historical MVP scope. For current iPhone platform support, see [Platform mapping](architecture.md#platform-mapping).

Publish these issues to the repository when GitHub authentication is restored. Keep the order because each issue ends in a state that the next issue can verify.

## 1. Create the native iOS project and verification command

Create an iOS 17 SwiftUI app with unit and UI test targets. Add deterministic fixture launch support and one command that builds and tests the app.

Acceptance criteria:

- A generic iOS Simulator build succeeds.
- Unit tests and one fixture UI smoke test run when CoreSimulatorService is available.
- The verification command reports unavailable simulator execution as INCONCLUSIVE.
- The app has no third-party runtime dependencies.

## 2. Model drafts and publication states

Add typed identifiers, connected accounts, app-owned videos, shared post text, provider configurations, immutable drafts, and the publication state reducer.

Acceptance criteria:

- The types reject mismatched providers, duplicate destinations, unavailable accounts, blank text, and invalid YouTube titles.
- Tests cover Unicode title derivation and every publication transition.
- Wire DTOs do not appear in the domain module.

## 3. Authenticate with Post0 and preserve the session

Host the first-party Post0 login flow and use one durable WebKit cookie store for the session. Perform native authenticated requests through the session boundary without putting credentials in URLs or logs.

Acceptance criteria:

- Relaunch restores a valid session.
- Expired sessions return to sign-in.
- Logout clears Post0 cookies and cancels in-flight authenticated work.
- Tests cover HttpOnly cookies, `showorg`, expiry, domain/path matching, and cookie rotation.

## 4. List and connect publishing accounts

Load `GET /integrations/list` and support the existing `/provider/add` account-connection flow with `ASWebAuthenticationSession` and `post0://integrations`.

Acceptance criteria:

- The app shows only supported Instagram, TikTok, and YouTube integrations.
- Disabled, refresh-needed, and incomplete accounts cannot be selected.
- The callback validates the expected URL shape and triggers an authoritative account refresh.
- YouTube's additional channel-selection step completes through the existing web flow.

## 5. Import and validate one MP4 video

Use `PhotosPicker` to import one video into app-owned storage. Read metadata with AVFoundation and enforce the MVP size policy before upload.

Acceptance criteria:

- The app never retains the picker temporary URL.
- Invalid containers, missing video tracks, oversized files, and copy failures produce specific errors.
- Replacing a video cleans up the unreferenced copy without deleting a file used by an active attempt.
- Tests include a real bundled MP4 fixture.

## 6. Upload video from disk with progress and cancellation

Build multipart content in a temporary file and upload with `URLSession.uploadTask(with:fromFile:)`.

Acceptance criteria:

- Upload never loads the entire video into `Data`.
- Progress uses bytes sent and total upload bytes.
- Cancellation removes staging data only after the upload task stops.
- A successful media receipt requires both a valid ID and path and can be reused by every selected destination.

## 7. Bridge provider settings safely

Initialize `/provider/:provider` with uploaded media and safe account context. Await web validation and parse the result into typed provider settings.

Acceptance criteria:

- TikTok sees the MP4 in both its integration context and `checkValidity` input.
- Direct-post account capabilities and disclosures are validated before submission.
- YouTube shows the derived title as read-only in native mode.
- Changing account, video, or relevant text invalidates stale settings.
- No auth cookie, JWT, or platform token enters bridge JSON.

## 8. Publish immediately and report each destination honestly

Upload once, submit each destination separately through `POST /posts`, and reconcile accepted jobs through a safe status projection.

Acceptance criteria:

- Instagram receives shared text as caption.
- TikTok direct video receives shared text as its title and caption.
- YouTube receives shared text as description and the derived title in settings.
- A receipt displays accepted or processing until Post0 reports a terminal state.
- A lost response displays outcome unknown and does not automatically resubmit.
- The app never calls a status endpoint that returns provider credential fields.

## 9. Verify accessibility and recovery behavior

Add deterministic UI coverage for the primary flow and critical failures.

Acceptance criteria:

- VoiceOver labels identify fields, progress, account names, and each destination result.
- Dynamic Type does not hide the publish action or error recovery.
- UI tests cover upload cancellation, invalid settings, partial acceptance, pending publication, session expiry, and relaunch reconciliation.

## 10. Run authenticated platform verification

Verify one real immediate video publication to Instagram, TikTok, and YouTube with approved production configuration.

Acceptance criteria:

- A configuration preflight reports presence and consistency without printing secret values.
- Each provider completes OAuth, upload, acceptance, and terminal publication observation.
- Evidence records the app build, account type, non-secret post ID, and final state.
- Any unavailable credential or account permission is reported as INCONCLUSIVE.
