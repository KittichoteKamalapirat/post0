# Review publication history

The authenticated home shows a calm, organization-wide record of recent publication activity before the user enters the composer.

## Sub-features

- `history-home` makes publication history the authenticated root while keeping Settings in the toolbar.
- `history-window` requests a fixed recent window through the safe date-bounded posts projection.
- `history-row` shows one destination row with channel, sanitized preview, publish time, and a semantic status.
- `history-refresh` supports pull-to-refresh, keeps the last good snapshot visible, and reports refresh failure without discarding it.
- `history-compose` pushes the retained composer from the in-content `New post` action and preserves history when navigating back.
- `history-recurrence` collapses recurring projections by post identifier and labels their outcome unknown rather than inventing separate publication results.

## How to get to it (user POV)

- Sign in to Postiz and arrive at `Publications`.
- Review scheduled, processing, published, failed, and unknown rows for the active organization.
- Pull down to refresh recent activity.
- Choose `New post` to open the composer, then use Back to return to the same history.
- Choose Settings from the toolbar without leaving the history hierarchy.

## Driving it with Postiz iOS harness

Preconditions:

- Doctor passes.
- Use `verify.sh composer` for the deterministic authenticated fixture. Despite its legacy target name, this recipe now starts at publication history and enters the composer through `New post`.
- Use `verify.sh all` for the full unit and UI suite.

- **History root.** Launch the authenticated fixture. `Publications`, `New post`, Settings, and rows for scheduled, processing, published, and failed states are visible.
- **Composer navigation.** Choose `New post`. The native composer appears with connected accounts. Use Back and confirm the same publication row remains visible.
- **Refresh.** Pull to refresh against a configured environment. Existing rows remain visible while refreshing and remain available with a retry message if refresh fails.
- **Empty history.** With an organization that has no non-draft posts in the recent window, confirm the empty explanation and `New post` action remain available.
- **Proof.** Capture the history root, the composer after `New post`, and the restored history after Back. The fixture proves navigation and status presentation, not live provider delivery.

## Gotchas

- The history window is intentionally bounded to 30 days before and after refresh time. It is not pagination or an all-time archive.
- Rows represent organization posts, one destination per backend post. Drafts are excluded.
- `QUEUE` is scheduled when its publish time is in the future and processing when due or past. Unknown server states stay unknown.
- The calendar projection can clone recurring posts across dates and can return projections outside the requested range. The client filters the range, collapses by post identifier, and does not claim a terminal recurring outcome.
- The detailed post endpoint is not used because its payload can include integration credentials.
- Publication times are not creation times. The UI labels them accordingly.
