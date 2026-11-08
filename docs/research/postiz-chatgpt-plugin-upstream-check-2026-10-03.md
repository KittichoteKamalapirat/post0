# Postiz ChatGPT plugin: upstream check (2026-10-03)

## Bottom line

The official Postiz ChatGPT plugin already exists and is backed by Postiz's MCP server. Its implementation is open source in `gitroomhq/postiz-app`, including the MCP server, OAuth consent flow, upload widget, and the JSON used for the ChatGPT app submission. However, using that directory listing is not the same as publishing this fork as its own three-platform ChatGPT app.

- If users may use **Postiz Cloud under the Postiz brand with all supported channels**, no implementation is needed: they can install the existing Postiz app and sign into Postiz.
- If this product needs its **own listing, identity, production environment, policies, or a hard Instagram/TikTok/YouTube-only boundary**, it still needs an upstream sync/backport, server-side platform enforcement, deployment configuration, and a separate OpenAI app submission.
- Merely filtering the account-list response is not a security or product boundary. The posting tool accepts an integration ID and loads it directly; every mutating/read tool that accepts a channel or post ID must enforce the allowed provider set on the server.

Postiz's own current product page confirms that the official directory app and custom MCP connector are two entry points to the same Postiz tool surface, and gives `https://mcp.postiz.com/mcp-oauth-dynamic` for custom connectors. It advertises all 30+ Postiz platforms, not only the three in scope here. [Postiz: ChatGPT connector](https://postiz.com/chatgpt)

## 1. What is open source, and where?

The relevant source is in the official AGPL-3.0 repository, [`gitroomhq/postiz-app`](https://github.com/gitroomhq/postiz-app). At the time of this check, the official default branch was `main` at commit [`3964536425371afc5de73999730636b9410bb794`](https://github.com/gitroomhq/postiz-app/commit/3964536425371afc5de73999730636b9410bb794), authored 2026-10-02 19:52:33 UTC. The latest release was [`v2.25.0`](https://github.com/gitroomhq/postiz-app/releases/tag/v2.25.0) at `8e42f09cb45c3b6be16656c2d23a372d5eb21053`, published 2026-10-02 11:21:13 UTC; `main` was five commits beyond it.

The open-source ChatGPT/MCP implementation includes:

- `chatgpt-app-submission.json`: OpenAI's `chatgpt-app-submission.v1` metadata, tool annotations/justifications, positive tests, and negative tests. [Source at upstream HEAD](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/chatgpt-app-submission.json)
- `libraries/nestjs-libraries/src/chat/start.mcp.ts`: the MCP servers, ChatGPT-specific `/mcp-oauth-chatgpt` resource/issuer, dynamic-client `/mcp-oauth-dynamic` resource/issuer, OAuth discovery, OpenAI verification challenge, MCP App resources, and self-hosted relay selection. [Source at upstream HEAD](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/libraries/nestjs-libraries/src/chat/start.mcp.ts)
- `apps/frontend/src/components/oauth/authorize.component.tsx`: the consent screen shown in the second screenshot, including “Sign in to Postiz” and the conditional “Use self-hosted” action. [Source at upstream HEAD](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/apps/frontend/src/components/oauth/authorize.component.tsx)
- `apps/frontend/src/components/oauth/self.hosted.component.tsx`: the self-hosted instance URL/API-key form. [Source at upstream HEAD](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/apps/frontend/src/components/oauth/self.hosted.component.tsx)
- `apps/backend/src/api/routes/oauth.controller.ts`, `libraries/nestjs-libraries/src/database/prisma/oauth/oauth.service.ts`, and `oauth.repository.ts`: authorization, token exchange, PKCE, dynamic client registration, userinfo/email claims, and self-hosted authorization storage. [Controller](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/apps/backend/src/api/routes/oauth.controller.ts), [service](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/libraries/nestjs-libraries/src/database/prisma/oauth/oauth.service.ts)
- `libraries/nestjs-libraries/src/chat/ui/upload.widget.ts` and the `upload.widget.*` tools: an MCP App widget that uploads local images/videos from ChatGPT into the Postiz media library. [Widget source](https://github.com/gitroomhq/postiz-app/blob/3964536425371afc5de73999730636b9410bb794/libraries/nestjs-libraries/src/chat/ui/upload.widget.ts)

The directory registration, publisher ownership, client credentials, deployed domains, policies, and secrets are not made reusable merely by publishing this code. The repository contains the submission description, but a different operator still needs its own OpenAI submission and production configuration; credentials must stay outside source control.

## 2. Does this checkout already contain it?

Partly. This checkout already has an older working foundation:

- MCP HTTP endpoints and organization-scoped bearer-token resolution in `libraries/nestjs-libraries/src/chat/start.mcp.ts:21-229`.
- An older OAuth consent page in `apps/frontend/src/app/(app)/oauth/authorize/page.tsx:1-209`.
- OAuth authorization/token endpoints in `apps/backend/src/api/routes/oauth.controller.ts:18-95`.
- Integration discovery in `libraries/nestjs-libraries/src/chat/tools/integration.list.tool.ts:10-61`.
- Draft/schedule/immediate post creation in `libraries/nestjs-libraries/src/chat/tools/integration.schedule.post.ts:25-235`.

It does **not** contain the current official ChatGPT app implementation as shipped upstream. Snapshot comparison against official `main` shows that this checkout is missing at least:

- `chatgpt-app-submission.json`;
- `/mcp-oauth-chatgpt`, `/mcp-oauth-dynamic`, and `/mcp-oauth-claude` route separation;
- Dynamic Client Registration and `register-client.dto.ts`;
- the current PKCE/redirect validation and email-claim/userinfo flow;
- the upload widget and its upload/status/ticket tools;
- the self-hosted relay and consent form;
- newer tools including post listing/settings, groups, URL upload, video status, and clipping;
- corrected `destructiveHint: true` on the schedule/publish tool.

The checkout's local HEAD is `72414247105038834b0a0ded163e503701815ee3` (`fix: make Post0 iOS scheme runnable`, 2026-10-02 12:54:04 +07:00). Its configured `origin` is `https://github.com/opunsosu/postiz-app.git`, which was not publicly resolvable through GitHub's API during this check. Its history is a short, locally squashed/custom history beginning at `552b0f041b91ea10c1ccfdc6f644782f22f9a879`, so an honest Git ahead/behind count against official upstream cannot be computed. The conclusions above come from a file-level comparison to official upstream HEAD, not an inferred merge-base.

## 3. What the screenshot redirect represents

Clicking “Install plugin” starts the OpenAI app's OAuth authorization flow. ChatGPT redirects to Postiz's `authorization_endpoint`; upstream advertises the frontend route `/oauth/authorize`. The page reads the OAuth request parameters, fetches app metadata, and displays the client name, logo, description, and requested capabilities.

- **Sign in to Postiz** sends an unauthenticated user through the normal Postiz Cloud login, returning to the same OAuth request. Once logged in, the screen changes to Authorize/Deny. Approval issues an OAuth authorization code and redirects it to ChatGPT; the backend exchanges that code for a Postiz token.
- **Use self-hosted** is not a direct browser-to-instance connection. The form asks for the public self-hosted instance URL and API key (or its MCP URL). Postiz Cloud stores the key encrypted, issues a `psh_` access token, and then relays MCP tool calls from the directory connection to that self-hosted server. Upstream explicitly says the instance must be publicly reachable over HTTPS. This is enabled only when Postiz Cloud sets `MCP_SELF_HOSTED_RELAY=true`; the release notes say to leave it unset on self-hosted installations. [v2.25.0 release notes](https://github.com/gitroomhq/postiz-app/releases/tag/v2.25.0)

There is an important video-flow limitation: upstream constructs the relayed self-hosted toolset from the ordinary agent tools and intentionally leaves out the `ui://` MCP App widgets that upload into Postiz Cloud. Therefore, selecting “Use self-hosted” does not automatically give the self-hosted target the same local-file upload widget used by the hosted ChatGPT app. A local-video-first product should test this path explicitly and will likely need its own updated MCP endpoint/widget or another secure upload handoff.

This checkout cannot currently reproduce the second screenshot's self-hosted option because it has neither `apps/frontend/src/components/oauth/self.hosted.component.tsx` nor `libraries/nestjs-libraries/src/chat/mcp.relay.service.ts`, and its consent page does not implement sign-in return or self-hosted selection.

## 4. Is filtering to Instagram, TikTok, and YouTube sufficient?

No. Filtering is part of the work, but filtering only the list returned to the model is insufficient.

The current list tool returns every integration from `getIntegrationsList(...)` and maps its `providerIdentifier`. The schedule tool later accepts arbitrary `integrationId` values and calls `getIntegrationById(organizationId, integrationId)` before creating the post. Therefore, a hidden but known integration ID can still reach publishing unless the schedule path itself rejects disallowed providers.

For a real three-platform product boundary:

1. Define one canonical allowlist used by all MCP tools. Likely identifiers are `youtube`, `tiktok`, `instagram`, and—if the approved Meta product and desired UX cover the separate Instagram Login provider—`instagram-standalone`. The latter is a distinct provider in `instagram.standalone.provider.ts`; do not include it accidentally.
2. Filter `integrationList`, but also enforce the same allowlist after organization-scoped lookup in `integrationSchedulePostTool`, `integrationSchema`, `triggerTool`, post-list/settings operations, clipping draft creation, and any future tool that accepts integration/post IDs.
3. Decide whether users may connect other platforms in the normal web/iOS product. If not, also filter/disable their connect UI and backend OAuth entry points. MCP filtering alone only limits ChatGPT, not the rest of the app.
4. Publish only the tools needed for the scoped product. For the requested upload-and-post flow, retain integration discovery, schema/settings, upload widget/status, and schedule/publish; omit unrelated AI generation/clipping tools unless the product promises them.
5. Update `chatgpt-app-submission.json`, marketing copy, screenshots, privacy disclosures, test cases, and reviewer account so the listing claims only the supported platforms.
6. Keep publish/schedule marked `readOnlyHint: false`, `openWorldHint: true`, `destructiveHint: true`. Upstream fixed this at commit [`6b102afb7eb535d677aec3302d7816e2a211fe89`](https://github.com/gitroomhq/postiz-app/commit/6b102afb7eb535d677aec3302d7816e2a211fe89) on 2026-10-02 20:46:19 +07:00; this checkout still says `destructiveHint: false` at `integration.schedule.post.ts:38`.

The three social-platform approvals remove an external review blocker, but the deployment still needs the correct local/production client IDs, secrets, scopes, redirect URLs, quotas, verified domains, and provider-specific configuration. No credential values should be committed.

## 5. Important upstream changes missing here

| Upstream commit | Date | Why it matters |
| --- | --- | --- |
| [`61cc2d474df58b4d6328b1be17ba95550f975859`](https://github.com/gitroomhq/postiz-app/commit/61cc2d474df58b4d6328b1be17ba95550f975859) | 2026-08-19 11:46:50 +07:00 | “better mcp for submission”; part of the directory-review hardening series. |
| [`267fd175d6c791472dd17b41388ce4f3a3a0e8d3`](https://github.com/gitroomhq/postiz-app/commit/267fd175d6c791472dd17b41388ce4f3a3a0e8d3) | 2026-08-19 13:59:43 +07:00 | ChatGPT Enterprise domain restrictions. |
| [`920da9ce562cc0e367d35a54671d0ec163ca3d3d`](https://github.com/gitroomhq/postiz-app/commit/920da9ce562cc0e367d35a54671d0ec163ca3d3d) | 2026-09-17 00:15:52 +07:00 | Limits email claims for dynamically registered clients to verified domains. |
| [`f22d8c82d6d959a14628da91a50b01afe1e187eb`](https://github.com/gitroomhq/postiz-app/commit/f22d8c82d6d959a14628da91a50b01afe1e187eb) | 2026-09-17 01:03:03 +07:00 | Accepts `client_secret_basic` and updates token-endpoint metadata/handling. |
| [`2a0d6885d3786c1f5b0812ab0ff479126320155c`](https://github.com/gitroomhq/postiz-app/commit/2a0d6885d3786c1f5b0812ab0ff479126320155c) | 2026-09-17 01:42:27 +07:00 | Separates the no-DCR issuer from the dynamic-registration issuer. |
| [`48490b815ddee008db8495933b0046f214c4d3da`](https://github.com/gitroomhq/postiz-app/commit/48490b815ddee008db8495933b0046f214c4d3da) | 2026-09-17 01:51:10 +07:00 | Serves the directory ChatGPT app on `/mcp-oauth-chatgpt`. |
| [`2c29ea3eeb66c34698bb8d2ab45aec6fc539f8d3`](https://github.com/gitroomhq/postiz-app/commit/2c29ea3eeb66c34698bb8d2ab45aec6fc539f8d3) | 2026-09-18 15:09:35 +07:00 | Adds the local-file upload widget for Claude and ChatGPT plus submission metadata. |
| [`876ab9e6d9545b1f9d290d449a157223b28fd34e`](https://github.com/gitroomhq/postiz-app/commit/876ab9e6d9545b1f9d290d449a157223b28fd34e) | 2026-10-02 18:17:21 +07:00 | Adds “Use self-hosted,” encrypted authorization storage, relay service, UI, schema changes, and environment switch. |
| [`6b102afb7eb535d677aec3302d7816e2a211fe89`](https://github.com/gitroomhq/postiz-app/commit/6b102afb7eb535d677aec3302d7816e2a211fe89) | 2026-10-02 20:46:19 +07:00 | Corrects destructive annotations for publishing/settings in the ChatGPT submission. |

Release `v2.24.0` describes the upload widget, ChatGPT-specific issuer, DCR, and richer agent tools as the shipped “ChatGPT app” work; release `v2.25.0` adds the self-hosted relay and schema migration. [v2.24.0](https://github.com/gitroomhq/postiz-app/releases/tag/v2.24.0), [v2.25.0](https://github.com/gitroomhq/postiz-app/releases/tag/v2.25.0)

## Recommended path

Treat current upstream as the implementation base rather than building a plugin from zero. First port or merge the upstream MCP/OAuth/app-submission changes through `v2.25.0` (including its Prisma schema changes), while preserving this fork's iOS/provider-review work. Then add a centralized three-platform policy enforced at every MCP mutation boundary, customize the app identity and submission JSON, deploy the ChatGPT-specific endpoint with the required OAuth configuration, test it privately, and submit this operator's own ChatGPT app.

For an immediate proof of concept, a custom connector to the fork's deployed, updated `/mcp-oauth-dynamic` endpoint is the fastest route. It validates the upload → platform-settings → explicit confirmation → publish flow before spending time on the public directory submission.
