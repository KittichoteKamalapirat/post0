# Native iOS MVP program

## Definition of done

The native iOS MVP is complete when a user can authenticate with Postiz, connect an Instagram, TikTok, or YouTube account, select an MP4 video, enter one shared post text value, satisfy required provider settings, upload the file with visible progress, and publish immediately. The app must report each destination's result without exposing platform credentials.

The repository must also contain passing unit tests for domain mapping and transport parsing, deterministic UI tests for the primary flow and error states, and a repeatable verification command. Real platform verification remains open until valid test accounts and credentials are available.

## Scope and rigor

The work has ten independently verifiable units. It crosses authentication, cookies, OAuth callbacks, media files, multipart upload, three provider contracts, and native UI. The rigor level is high because failures can expose credentials, lose a large upload, or publish incorrect content.

Known external blockers are invalid GitHub CLI authentication and unavailable production test credentials. Simulator access was granted and the local suite is verified.

## Data shape

The app will organize state around these domain concepts:

- `ConnectedAccount` identifies a Postiz integration and its provider.
- `LocalVideo` owns a sandboxed file URL plus validated metadata.
- `PostText` stores the shared user text after validation.
- `ProviderConfiguration` represents only settings required by the selected provider.
- `DraftPost` contains one video, one text value, selected accounts, and provider configurations.
- `PublishState` is an explicit state machine for upload and per-account publication results.

Network response types remain private to the networking module. Boundary parsers convert responses into these domain types.

## Work units

1. Create a clean SwiftUI project with unit and UI test targets.
2. Add deterministic fixtures and a single verification command.
3. Implement Postiz authentication and session-cookie persistence.
4. Load connected accounts and host the existing provider connection pages.
5. Import videos with `PhotosPicker`, copy them into app storage, and validate metadata.
6. Upload from a file URL with progress and cancellation.
7. Build the composer and map shared text to each provider contract.
8. Submit immediate posts and model per-account progress, failure, and retry.
9. Add accessibility coverage and verify the full mocked user flow.
10. Verify real Instagram, TikTok, and YouTube accounts when credentials are available, then publish the GitHub issues and pull requests.

Each unit must end with a build or behavior check before the next unit starts.

## Parallel ownership

Architecture candidates may work in separate temporary directories. Implementation agents must use separate worktrees or own disjoint files. The coordinator alone merges shared project files and updates the decision log.

## Reversible defaults

- The customer-facing app name is `Post0`, its bundle identifier is `com.kittishane.post0`, and `Postiz` remains only an internal upstream/codebase name where renaming would add risk without changing the product.
- The deployment target is iOS 17 unless an imported API requires a newer version.
- The first release publishes immediately and does not schedule posts.
- The composer has one field labeled `Post text`.
- YouTube derives its title from the first non-empty line and limits it to 100 UTF-16 code units, matching the backend contract.
- First comments are omitted because the current Postiz providers support them only for Instagram.
- SwiftUI owns the first-release settings forms. TikTok settings are checked against live account permissions before upload.

## Completion status

Work units 1 through 9 are complete. The generic simulator build and all 73 unit and UI tests pass. The remaining external checks are a real publish to each approved provider and GitHub issue or pull-request publication after credentials are available. Their absence is recorded as INCONCLUSIVE rather than passed.

## Verification ladder

1. Swift compilation for a generic iOS Simulator destination.
2. Unit tests for domain construction, mapping, parsing, and state transitions.
3. UI tests with deterministic launch fixtures.
4. Simulator walkthrough with screenshots of the primary states.
5. Authenticated backend smoke test.
6. One real publish per provider.

VERIFIED requires the relevant rung to run against the produced artifact. A missing credential or unavailable external service is INCONCLUSIVE, not a pass.
