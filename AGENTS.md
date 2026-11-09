# Agent guidance

Read `CLAUDE.md` before changing this repository. It contains the project structure, package manager rules, frontend conventions, and backend layering requirements.

## Branch and merge workflow

`main` is the default and production branch. This repository has no `develop` branch. When the project owner asks to merge completed work without naming a target, use `main`.

Make changes on a feature branch, verify them, and open a pull request targeting `main`. Merge the pull request after its required checks pass. A push to `main` builds and publishes the production container image, then triggers a Railway redeploy. After merging, verify the deployment as described below.

## Platform API approval status

As of October 1, 2026, the project owner reports that the production API submissions required by this app are approved for these platforms:

- Meta for Instagram
- TikTok
- Google for YouTube

Do not treat platform review as an open blocker for these integrations. Before implementing or testing a flow, confirm that the local environment has the required client identifiers, secrets, redirect URLs, scopes, and platform-specific configuration. Never commit credentials or access tokens.

## TikTok publishing rules

Treat TikTok's creator-info response as the source of truth for each connected account. Do not hard-code `PUBLIC_TO_EVERYONE`, interaction controls, or video-duration limits. Account privacy and TikTok permissions determine which values are available.

For Direct Post, commercial disclosure requires `brand_organic_toggle`, `brand_content_toggle`, or both. The composer must block scheduling and immediate publishing before the API call when disclosure is enabled without either selection. Keep the composer preflight and the provider validation consistent.

TikTok does not allow branded content with `SELF_ONLY`. When `SELF_ONLY` is selected, keep the reason that Branded content is disabled visible beside that control. Behavior tests for these publishing blocks live beside the TikTok provider in `apps/frontend/src/components/new-launch/providers/tiktok/`.

## Production container deployment

The production Postiz service on Railway pulls the private image `ghcr.io/kittichotekamalapirat/post0:latest`. Railway needs a GitHub Container Registry credential with `read:packages`. Store the credential only in Railway or another secret store. Follow `docs/operations/railway-ghcr.md` when configuring or rotating it.

Verify deployment health in both places. Railway must report the new deployment as `ACTIVE`, and `https://post0.ai` must return a successful HTTP response. Verify release identity with an immutable image digest, a commit identifier, or behavior introduced by that release. A successful container-image build does not prove that production updated.

## Authentication

Post0 stores sign-ins in `AuthIdentity` (users have no `providerName`) and has its own OAuth design for MCP clients. Read `docs/architecture/authentication.md` before changing sign-in, tokens or OAuth, or before syncing with upstream Postiz.
