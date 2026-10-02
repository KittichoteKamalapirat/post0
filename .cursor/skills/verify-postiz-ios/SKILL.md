---
name: verify-postiz-ios
description: Verify the native Postiz iOS app in Simulator, including sign-in shell, connected-account composer, video posting, provider settings, and publication results. Use when changing apps/ios or its web provider bridge.
---

# Verify Postiz iOS

Use this skill to understand and prove the native iOS user experience. Read `features/README.md` first, then the feature file that matches the change.

## Launch

Run from the repository root.

```bash
.cursor/skills/verify-postiz-ios/scripts/verify.sh doctor
.cursor/skills/verify-postiz-ios/scripts/verify.sh composer
```

The helper selects an available iPhone Simulator without hard-coding a UDID, builds the `Postiz` scheme, launches the app through XCUITest with deterministic fixture data, and drives the requested path. A zero exit status and a result bundle under `.verification-artifacts/postiz-ios/<run-id>/` mean the run completed.

Use `signed-out`, `composer`, or `all` as the verification target. Live authentication and provider publication use production `https://post0.ai` by default and require explicitly supplied test accounts. Never place credentials in launch arguments, URLs, logs, or evidence.

## Doctor

Run this before driving the app or whenever Simulator behavior looks stale.

```bash
.cursor/skills/verify-postiz-ios/scripts/verify.sh doctor
```

Doctor is read-only. It checks Xcode, the generated project and scheme, the application plist, and the availability of an iPhone Simulator. Do not drive a shared booted Simulator manually. The XCUITest harness owns app launch and termination for its run.

## Drive

The stable harness is `PostizUITests`. It uses accessibility identifiers rather than screen coordinates.

```bash
.cursor/skills/verify-postiz-ios/scripts/verify.sh signed-out
.cursor/skills/verify-postiz-ios/scripts/verify.sh composer
.cursor/skills/verify-postiz-ios/scripts/verify.sh all
```

`signed-out` drives the deterministic signed-out shell. `composer` drives the authenticated native composer fixture and checks the Instagram, TikTok, and YouTube account entries plus the disabled publish state. `all` runs the complete unit and UI suite through the repository's canonical verifier.

For a live provider flow, first confirm the environment has approved test credentials and correct redirect URLs. Then launch the production build through Xcode and follow the matching feature file. Do not report a fixture run as proof of OAuth, upload transport, or real provider publication.

## Evidence

Fixture runs retain these artifacts under `.verification-artifacts/postiz-ios/<run-id>/`:

- `command.log` contains the invoked target, selected simulator, test output, and exit status.
- `Test.xcresult` contains assertions, timing, device metadata, and XCUITest activity.
- Successful UI tests attach a screenshot of the observed end state to the result bundle.

Proof must name the feature ID and entry point. It must capture the user action and observable result. For mutations, confirm the result through a second user-facing view or safe status response. A unit test alone does not verify a mapped UI feature. A fixture proves only the boundary it models. Missing live credentials make provider verification inconclusive, never passed.

## Cleanup

The helper creates derived data in a unique temporary directory and removes only that directory on exit. It does not erase, shut down, or delete a pre-existing Simulator. Evidence is outside the temporary directory and survives cleanup.

If a manual live run was started, terminate only the app instance you launched:

```bash
xcrun simctl terminate <simulator-udid> com.kittishane.post0
```

Do not use `shutdown all`, erase a shared Simulator, or delete `.verification-artifacts` during cleanup.

## Helpers

`.cursor/skills/verify-postiz-ios/scripts/verify.sh` is the only helper. Its interface is:

```text
verify.sh doctor|signed-out|composer|all
```

Run it from any directory inside the checkout. It resolves the repository root from its own location.
