# Postiz iOS verification map

This directory is the maintained map of the native Postiz iOS user experience. Read this index before changing or verifying the app, then open the feature file whose behavior is in scope.

## Baseline preconditions

- Generate and build `apps/ios/Postiz.xcodeproj` from the repository root.
- Run `.cursor/skills/verify-postiz-ios/scripts/verify.sh doctor` and require a valid Postiz scheme, plist, Xcode installation, and available iPhone Simulator.
- Use the signed-out or authenticated launch fixture for deterministic shell, publication history, and composer checks.
- Use dedicated test accounts for live Postiz, Instagram, TikTok, or YouTube checks.
- Never put session cookies, access tokens, or provider credentials in URLs, launch arguments, screenshots, or logs.
- Do not drive a shared Simulator manually. XCUITest owns fixture launches.

## Driving conventions

- Start each recipe from its stated preconditions.
- Prefer accessibility identifiers and visible labels over coordinates.
- Treat fixture behavior and live-provider behavior as separate verification levels.
- Use `post0://auth/callback` only for the email-login fallback callback and `post0://integrations` only for account connection.
- Preserve the selected app-owned video until publishing ends or the user starts a new post.
- Do not retry an unknown publication outcome without reconciling status first.

## Proof and skip reporting

- Record the feature ID, entry point, simulator model, OS version, and build result.
- Retain `command.log` and `Test.xcresult` for fixture runs.
- Capture both the user action and resulting visible state.
- For a real publication, record safe post identifiers and sanitized platform status. Never capture tokens or provider response secrets.
- Report missing credentials, unavailable accounts, or external provider failures as inconclusive.
- Do not claim one provider is verified because another provider passed.

## Feature entry contract

Each feature file describes user-visible behavior through exactly four sections. `Sub-features` defines stable feature IDs. `How to get to it (user POV)` lists entry points. `Driving it with Postiz iOS harness` pairs actions with observable outcomes. `Gotchas` records traps and verification boundaries.

## Features

- [Sign in and restore session](./sign-in-and-session.md) covers the signed-out shell, web sign-in, callback, restoration, expiry, and sign-out.
- [Connect social accounts](./connect-accounts.md) covers adding and refreshing Instagram, TikTok, and YouTube accounts.
- [Choose and prepare a video](./choose-video.md) covers Photos selection, MP4 validation, replacement, limits, and owned-file cleanup.
- [Compose a multi-platform post](./compose-post.md) covers shared post text, account selection, TikTok settings, YouTube title derivation, and validation.
- [Review publication history](./publication-history.md) covers the authenticated home, bounded organization history, status presentation, refresh behavior, and composer navigation.
- [Publish and recover results](./publish-and-results.md) covers upload, per-account submission, duplicate prevention, status reconciliation, and starting a new post.
