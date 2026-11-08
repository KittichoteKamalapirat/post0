# Publish and recover results

Publish sends one uploaded video to each selected destination, shows independent results, prevents accidental duplicate submission, and reconciles accepted posts after delays or relaunch.

## Sub-features

- `publish-upload` uploads the selected video once with visible progress.
- `publish-destinations` submits each selected account independently.
- `publish-result` distinguishes accepted, processing, published, failed, unknown, and cancelled states.
- `publish-no-duplicate` prevents resubmission after any destination may have been accepted.
- `publish-refresh` refreshes slow provider statuses manually and on foreground entry.
- `publish-relaunch` restores unresolved post IDs for the same authenticated user and organization.
- `publish-new-post` clears the completed draft only when the user chooses `Start a new post`.

## How to get to it (user POV)

- Complete a valid composer draft with a video, post text, and at least one account.
- Choose `Publish now`.
- Observe upload and each account under `Results`.
- Choose `Refresh statuses` if a provider remains processing.
- Choose `Start a new post` after submission to clear the draft intentionally.

## Driving it with Postiz iOS harness

Preconditions:

- Doctor passes.
- Fixture checks may prove reducer and transport behavior, but a real publication requires dedicated connected provider accounts.
- Use content that is safe to publish and remove later if the provider supports deletion.

- **Upload once.** Choose `Publish now`. `Uploading video` advances and becomes `Video uploaded`; multiple destinations reuse the same upload receipt.
- **Independent submission.** Each selected account gets its own `Results` row and can succeed or fail without changing another account's result.
- **Duplicate gate.** After any submission attempt that may have reached Postiz, `Publish now` remains unavailable and `Start a new post` appears. A failed video replacement does not unlock resubmission.
- **Slow status.** Leave an accepted post processing beyond the initial observation window, then choose `Refresh statuses` or foreground the app. The matching result row and recent-status banner converge on the terminal state.
- **Relaunch recovery.** Terminate after acceptance, relaunch with the same Postiz user and organization, and confirm the pending result is reconciled. Sign in as a different user and confirm the prior account name is never shown.
- **Unknown outcome.** Interrupt the response after dispatch. The app reports an unconfirmed status and instructs the user to check status before retrying.
- **Proof.** Capture upload progress, per-account results, the locked duplicate gate, and a terminal status from a second view or relaunch. Record only safe post IDs and sanitized errors.

## Gotchas

- A successful Postiz response means accepted for processing, not necessarily published by the provider.
- Do not automatically retry an unknown outcome. The current create-post endpoint has no client idempotency contract.
- Status reconciliation uses the safe date-bounded calendar projection, not the credential-bearing detailed post response.
- Pending records are scoped to the authenticated user and organization. Changing identity intentionally hides and removes records from another scope.
- Live external verification is provider-specific. Report each Instagram, TikTok, and YouTube result separately.
