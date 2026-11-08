# Compose a multi-platform post

Compose post lets a user write one shared text value, select connected destinations, and configure only the settings required by TikTok and YouTube.

## Sub-features

- `compose-shared-text` uses one field for Instagram caption, TikTok text, and YouTube description.
- `compose-accounts` selects one or more ready destinations grouped by provider.
- `compose-tiktok` configures privacy, interactions, commercial disclosure, brand identity, and AI disclosure.
- `compose-youtube` configures visibility and made-for-kids while deriving the title.
- `compose-limits` enforces provider text limits and Instagram's video-duration limit before upload.
- `compose-readiness` explains why `Publish now` is disabled.

## How to get to it (user POV)

- Sign in and open `New post`.
- Choose a valid video.
- Enter content in `Post text`.
- Enable one or more account switches under `Publish to`.
- Configure the provider sections that appear for selected TikTok or YouTube accounts.

## Driving it with Postiz iOS harness

Preconditions:

- Doctor passes.
- Use the authenticated fixture for deterministic account grouping and initial validation.
- Use a live or extended fixture with a selected video to prove enabled publishing and provider forms end to end.

- **Composer shell.** Run `.cursor/skills/verify-postiz-ios/scripts/verify.sh composer`. The result contains `Post text`, `Choose video`, the three fixture providers, `Connect account`, `Sign out`, and a disabled `Publish now` button.
- **Shared text.** Enter a first line and optional following description. The same text remains visible while destinations change.
- **Select TikTok.** Enable a TikTok account. `TikTok settings` appears with privacy, interaction, disclosure, brand, and AI controls.
- **Select YouTube.** Enable a YouTube account. `YouTube settings` appears. The first nonempty line is shown as the read-only `YouTube title`.
- **Validate.** Omit a video, text, or destination in turn. The composer shows the corresponding explanation and keeps `Publish now` disabled. Then test provider length and disclosure conflicts.
- **Proof.** Retain the authenticated fixture result. For extended checks, capture the account selection, conditional settings section, derived YouTube title, and visible validation state.

## Gotchas

- YouTube title length follows the backend's UTF-16 limit, not Swift grapheme count.
- Instagram, TikTok, and YouTube text limits differ. Selecting more providers applies the strictest selected constraint.
- TikTok creator permissions and maximum duration are checked live before upload; the static form is not the final authority.
- Unavailable accounts cannot be selected.
