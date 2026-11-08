# ChatGPT plugin / MCP social publishing feasibility

Research date: 2026-10-03 (Asia/Bangkok)

## Executive conclusion

Yes. Postiz can be offered as a public ChatGPT plugin backed by a remote Model Context Protocol (MCP) server. A user can attach a video, select one or more connected Instagram, TikTok, or YouTube channels, supply or generate copy, review platform-specific settings, and then ask Postiz to publish immediately or schedule the post.

This is not a greenfield integration. The repository already starts an HTTP MCP server, advertises OAuth discovery endpoints, resolves bearer tokens to Postiz organizations, and exposes a scheduling tool. The social providers already implement the relevant platform OAuth scopes and publishing paths. The work is primarily a productized, reviewable ChatGPT surface around those capabilities, plus security and UX hardening.

The recommended public product name is **a ChatGPT plugin powered by a remote MCP server**, with an optional **MCP App UI** for video selection, preview, privacy options, and final consent. OpenAI's current developer documentation uses “plugin” for the distributable package and directory listing; the plugin may contain an MCP connection, skills, or both. MCP Apps is the cross-host UI standard used by an optional embedded interface. [OpenAI: ChatGPT plugins](https://developers.openai.com/chatgpt), [OpenAI: MCP server and UI quickstart](https://developers.openai.com/plugins/build/app-quickstart), [OpenAI: plugin packaging](https://developers.openai.com/plugins/build/plugins)

## Recommended user experience

1. The user installs the Postiz plugin and links their Postiz account through OAuth.
2. A read-only `list_channels` tool shows the Instagram, TikTok, and YouTube channels already connected to that Postiz organization.
3. The user attaches a video in ChatGPT or selects it in an optional Postiz MCP App UI.
4. An `upload_media` tool accepts the ChatGPT file parameter, immediately copies the file from its temporary download URL into Postiz-controlled storage, validates it, and returns an opaque Postiz asset ID.
5. A `prepare_post` tool returns a preview and the exact required settings for each selected platform. It does not publish.
6. The user reviews the destination accounts, title/caption/description, privacy, scheduling time, and TikTok-specific controls. The UI obtains explicit consent.
7. A separate `publish_post` or `schedule_post` tool performs the external write. It returns a Postiz job/post ID and per-platform status.
8. A read-only `get_publish_status` tool reports processing, moderation, success, or a platform error.

This separation is important. Publishing is externally visible and difficult to reverse, while video processing is asynchronous on all three platforms. A draft/preview step makes the final action understandable and sharply limits accidental posting.

## What already exists in this repository

- `libraries/nestjs-libraries/src/chat/start.mcp.ts:21-228` starts a Mastra MCP server over HTTP. It has a bearer-token endpoint at `/mcp`, an OAuth-protected endpoint at `/mcp-oauth`, protected-resource metadata, authorization-server metadata, and organization-scoped request context.
- `libraries/nestjs-libraries/src/chat/tools/integration.schedule.post.ts:31-126` already exposes `schedulePostTool`, supports `draft`, `schedule`, and `now`, and routes posts to selected integration IDs.
- That tool currently accepts attachment URL strings rather than ChatGPT file objects (`integration.schedule.post.ts:88-90`). Native ChatGPT file intake is therefore a missing adapter, not a missing publishing engine.
- The repository already requests the relevant social scopes: Instagram `instagram_content_publish` (`instagram.provider.ts:28-35`), TikTok `video.publish` / `video.upload` (`tiktok.provider.ts:27-34`), and YouTube `youtube.upload` (`youtube.provider.ts:58-62`).
- The public API already has media upload and post-creation routes in `apps/backend/src/public-api/routes/v1/public.integrations.controller.ts`; the MCP implementation can reuse the same service layer rather than bypassing the repository's Controller → Service → Repository convention.

### Important existing gaps

1. `schedulePostTool` advertises `destructiveHint: false` even though it can publish immediately, schedule external posts, and enqueue work. OpenAI explicitly classifies public posting and other irreversible external effects as destructive/open-world behavior. The publishing tool should be `readOnlyHint: false`, `destructiveHint: true`, and `openWorldHint: true`; its UI should expect approval-gated arguments. The current instruction to retry errors without asking again should not apply to a consequential publish action. [OpenAI: remote MCP review requirements](https://developers.openai.com/plugins/deploy/app-review), [OpenAI: build an MCP server](https://developers.openai.com/plugins/build/mcp-server)
2. The current MCP OAuth surface is close but should not be assumed ChatGPT-compliant without testing. OpenAI requires OAuth 2.1/MCP discovery, PKCE S256, resource-parameter propagation, supported token authentication metadata, and per-request issuer/audience/expiry/scope validation. The repository advertises S256 but its current authorization and token DTO/service do not carry or verify `code_challenge`, `code_verifier`, `resource`, audience, expiry, or scopes. Its metadata also does not advertise a client-registration method or `token_endpoint_auth_methods_supported`. Use CIMD (preferred), DCR, or a correctly registered predefined ChatGPT client, then run the full flow in developer mode. [OpenAI: plugin authentication](https://developers.openai.com/plugins/build/auth)
3. `/mcp/:id` embeds a Postiz API key in the URL. It may remain useful for local clients but should not be the public ChatGPT connection. Public ChatGPT should use `/mcp-oauth` and OAuth bearer tokens; never expose Postiz or social-platform credentials in tool arguments, URLs, metadata, or results.
4. No populated local runtime environment file was found at the standard repository paths checked. `.env.example` contains empty `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `TIKTOK_CLIENT_ID`, and `TIKTOK_CLIENT_SECRET` placeholders. Before implementation/testing, confirm the deployment has every client ID/secret, exact redirect URI, required scope, verified media domain, and live/approved platform configuration. Do not commit credentials or tokens.

## ChatGPT / OpenAI requirements

### Remote MCP server

For public submission, the server must use MCP Streamable HTTP at a stable, publicly reachable HTTPS URL (normally `/mcp`), preserve authorization boundaries, and remain reachable for review and domain verification. A local or temporary tunnel is sufficient for developer-mode testing but not public submission. OpenAI also recommends production logging/metrics, rate limits, secret management, rollback/versioning, and backward-compatible tool schemas. [OpenAI: build an MCP server](https://developers.openai.com/plugins/build/mcp-server)

Postiz should expose focused tools rather than one overloaded agent tool. Suggested contract:

| Tool | Mutation | Key behavior |
| --- | --- | --- |
| `get_profile` | Read-only | Stable opaque Postiz identity; mark `_meta["openai/profile"]: true` for multi-account clarity |
| `list_channels` | Read-only | Only channels accessible to the authenticated Postiz organization |
| `upload_media` | Write, not public | File parameter → validated Postiz asset ID; safe retry via idempotency key |
| `prepare_post` | Draft/write | Normalize copy and return per-platform validation/preview; no social publish |
| `publish_post` | Destructive/open-world | Exact targets and settings; require confirmation; idempotency key prevents duplicates |
| `schedule_post` | Destructive/open-world | Same safeguards; return scheduled job IDs |
| `get_publish_status` | Read-only | Per-platform async state and actionable errors |

Every request must be authorized server-side from the bearer token. Tool inputs are untrusted, and model behavior is not an authorization mechanism. OpenAI recommends a profile tool for distinguishing multiple linked accounts and requires the MCP server to keep every call scoped to the selected credentials. [OpenAI: plugin authentication](https://developers.openai.com/plugins/build/auth), [OpenAI: build an MCP server](https://developers.openai.com/plugins/build/mcp-server)

### OAuth and account linking

The ChatGPT link should authenticate the user's **Postiz account/organization**. Postiz remains the authorization broker and stores the previously granted Instagram, TikTok, and Google tokens server-side. ChatGPT should never receive those downstream platform tokens.

For the public connection, implement the current MCP OAuth contract:

- protected-resource metadata at `/.well-known/oauth-protected-resource`;
- OAuth/OIDC discovery metadata from the declared authorization server;
- authorization-code flow with PKCE S256;
- `resource` echoed through authorization and token exchange and validated as the token audience;
- explicit scopes, ideally separating `channels:read`, `media:write`, and `posts:write`;
- CIMD (preferred), DCR, or a predefined client configured with the exact callback URI shown in the plugin management page;
- validation of token signature or secure token lookup, issuer, audience/resource, expiry, revocation, and scopes on every call.

OpenAI supports CIMD public-client `none` or `private_key_jwt`; other predefined/DCR clients may use advertised compatible methods such as `client_secret_post` or `client_secret_basic`. ChatGPT cannot authenticate users with an API key pasted into a tool input. [OpenAI: plugin authentication](https://developers.openai.com/plugins/build/auth)

### Publishing confirmation and tool annotations

OpenAI requires confirmation for consequential writes and says tool annotations must match actual behavior. Public posting is an open-world operation and is explicitly named in review guidance; sending or publishing content that cannot be reliably undone is destructive. Therefore:

- keep copy generation and preview separate from publishing;
- show the final channel identities, content, privacy, and timing before the publish call;
- use accurate `readOnlyHint`, `destructiveHint`, and `openWorldHint` values;
- do not automatically retry a failed publish unless an idempotency key proves it will not duplicate content;
- return concise results without access tokens, internal logs, or unnecessary personal identifiers.

Approval-gated tool UI must tolerate absent initial `toolInput`; ChatGPT provides the arguments to the widget after approval. [OpenAI: plugin UI reference](https://developers.openai.com/plugins/reference), [OpenAI: plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines), [OpenAI: remote MCP review requirements](https://developers.openai.com/plugins/deploy/app-review)

### Video/file handling

ChatGPT plugins can declare top-level file inputs with `_meta["openai/fileParams"]`. Each file object must declare `download_url`, `file_id`, `mime_type`, and `file_name`, with only `download_url` and `file_id` required. An MCP App UI can also use `window.openai.uploadFile`, `selectFiles`, and `getFileDownloadUrl`; the file library is optional and must be feature-detected. OpenAI added non-image support to `uploadFile` on 2026-03-09. [OpenAI: plugin UI/file reference](https://developers.openai.com/plugins/reference), [OpenAI: plugin changelog](https://developers.openai.com/plugins/changelog)

The official plugin reference does not promise a video-specific maximum size or universal video availability for every account/surface. Treat the supplied download URL as temporary: fetch it promptly, stream into Postiz storage, validate MIME by content rather than trusting the filename, reject unsupported codecs/sizes before publishing, and remove temporary media under a documented retention policy. Prototype realistic large videos early. Provide a fallback that opens the normal Postiz upload flow if a ChatGPT surface cannot supply the video.

Do not pass the temporary ChatGPT URL directly to Instagram/TikTok. Meta and TikTok may fetch later, after that URL has expired. First persist the media and, where needed, expose a short-lived signed URL from a Postiz-controlled, verified domain for the platform's fetch window.

### Submission and distribution

A public plugin needs a package/ZIP and remote MCP connection, verified individual or business publisher identity, appropriate OpenAI organization permissions, a logo/icon, product/support/privacy/terms HTTPS URLs, a stable production MCP domain, and reviewer access. Initial MCP review requires five positive cases, three negative cases, a reviewer-accessible walkthrough video, and a fully functional demo account that does not require MFA/email/SMS/private-network intervention. After approval, the owner explicitly publishes it; it then becomes searchable by exact name or direct directory link in the universal ChatGPT/Codex directory. Featured placement or proactive suggestions are discretionary. [OpenAI: upload and submit a plugin](https://developers.openai.com/plugins/deploy/submission), [OpenAI: remote MCP review requirements](https://developers.openai.com/plugins/deploy/app-review)

Use developer mode first for private testing. Workspace-only publishing is distinct from public directory publication. At the time of research, OpenAI says projects with EU data residency cannot submit MCP-backed plugins for review, so use a global-data-residency OpenAI project for submission. [OpenAI: plugin packaging](https://developers.openai.com/plugins/build/plugins), [OpenAI: remote MCP review requirements](https://developers.openai.com/plugins/deploy/app-review)

## Social-platform constraints

The repository owner reports that the relevant production API submissions were approved as of 2026-10-01. These reviews are therefore not treated as open blockers below. They remain launch gates to verify against the actual production apps/projects, because an approved historical submission does not prove that the deployed credentials, redirect URIs, scopes, access level, quota, and account authorization are currently correct.

### Instagram

- Publishing is available only for Instagram Professional accounts (Business or Creator), not consumer accounts. With Facebook Login, the professional account must be linked to a Facebook Page; this matches the existing provider. Meta also offers Instagram Login, which uses the newer `instagram_business_basic` and `instagram_business_content_publish` scopes and does not require a linked Page. [Meta: official Instagram API collection](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)
- Reel publishing is asynchronous: create a `REELS` media container using a publicly reachable `video_url`, poll the container until `FINISHED`, then call `media_publish`. [Meta: official Instagram API collection](https://www.postman.com/meta/workspace/instagram/documentation/23987686-9386f468-7714-490f-9bfc-9442db5c8f00)
- Current Reel constraints in Meta's official collection are MOV/MP4, AAC audio up to 48 kHz, HEVC/H.264, 23–60 fps, at most 1920 horizontal pixels, recommended 9:16, at most 25 Mbps video / 128 kbps audio, 3 seconds–15 minutes, and at most 1 GB. [Meta: official Instagram API collection](https://www.postman.com/meta/workspace/instagram/documentation/23987686-9386f468-7714-490f-9bfc-9442db5c8f00)
- Instagram uses a caption rather than a separate video title and description. Map a generic ChatGPT request deliberately: for example, use `title + "\n\n" + description` as the caption only after previewing it to the user.
- Query the account's current content publishing usage/limit rather than hardcoding a daily ceiling. Public use outside app roles requires the applicable Meta access level and app review. [Meta: content publishing limit](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit), [Meta: access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels), [Meta: app review](https://developers.facebook.com/docs/app-review)

### TikTok

- Direct Post requires the authorized user to grant `video.publish`; draft/inbox upload uses `video.upload`. The client must query fresh creator information before posting. [TikTok: API scopes](https://developers.tiktok.com/docs/en/tiktok-api-scopes), [TikTok: Direct Post](https://developers.tiktok.com/docs/en/content-posting-api-get-started)
- TikTok mandates unusually specific user-control UX: identify the creator account, validate the creator-specific maximum duration, require the user to choose privacy with no default, keep comment/duet/stitch choices unchecked and honor disabled capabilities, show a preview, allow editing of suggested caption/hashtags, obtain explicit upload consent, present commercial-content and music-use declarations, support AI-content disclosure where applicable, and explain asynchronous processing. A generic invisible `publish_post` call is not enough; the MCP App UI should implement these controls. [TikTok: content sharing guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines), [TikTok: Direct Post reference](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post)
- Transfer can be `FILE_UPLOAD` or `PULL_FROM_URL`. Pull URLs must be HTTPS, redirect-free, remain available for the required window, and use a verified domain or URL prefix. Current video limits are MP4/WebM/MOV; H.264/H.265/VP8/VP9; 23–60 fps; each dimension 360–4096 pixels; at most 4 GB. The API ceiling is 10 minutes, but the lower `max_video_post_duration_sec` returned for the creator controls. Chunk uploads are sequential and the upload URL expires after one hour. [TikTok: media transfer guide](https://developers.tiktok.com/docs/en/content-posting-api-media-transfer-guide), [TikTok: Direct Post reference](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post)
- Caption/title is limited to 2,200 UTF-16 code units. Each user token is limited to six initialization requests per minute. Completion is asynchronous; poll status or consume webhooks. [TikTok: Direct Post reference](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post), [TikTok: post status](https://developers.tiktok.com/docs/en/content-posting-api-reference-get-video-status)
- Unaudited clients are private-only and heavily user-capped; audited and unaudited clients still have per-client creator caps and per-creator daily posting limits. The reported production approval should be verified against the specific TikTok client ID used in deployment. TikTok positions Direct Post as a creator-facing experience for authentic/original content, not a private uploader used only by an internal team or silent arbitrary cross-platform copying. [TikTok: content sharing guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines), [TikTok: app review](https://developers.tiktok.com/docs/en/app-review-guidelines)

### YouTube

- Use per-user OAuth 2.0; least privilege for upload is `https://www.googleapis.com/auth/youtube.upload`. `videos.insert` accepts a resumable video upload plus title, description, tags, category, privacy, scheduling, made-for-kids, and synthetic-media metadata. [Google: `videos.insert`](https://developers.google.com/youtube/v3/docs/videos/insert)
- Current upload constraints are at most 256 GB with `video/*` or `application/octet-stream`. The current default project allocation is 100 `videos.insert` calls per day; additional quota requires an audit. [Google: `videos.insert`](https://developers.google.com/youtube/v3/docs/videos/insert), [Google: quota and compliance audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- Unverified API projects created after 2020-07-28 have API uploads forced to private; the production project's audit status must be verified. Google OAuth verification may also apply to the requested scopes and user population. [Google: `videos.insert`](https://developers.google.com/youtube/v3/docs/videos/insert), [Google: OAuth app verification](https://support.google.com/cloud/answer/13463073)
- Required minimum functionality includes a clearly user-initiated YouTube upload, identified target channel, title (up to 100 characters), description (up to 5,000 bytes), explicit public/private/unlisted choice, the ability to select or deselect YouTube in a multi-platform operation, final user control over suggested metadata, and consent/certification before upload. [Google: YouTube required minimum functionality](https://developers.google.com/youtube/terms/required-minimum-functionality), [Google: YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies)

## Recommended delivery plan

### Phase 1 — developer-mode proof of concept

- Harden `/mcp-oauth` to the current OAuth 2.1/MCP contract and connect it in ChatGPT developer mode.
- Replace the broad scheduling tool for this use case with the focused tools listed above.
- Implement one native file parameter and stream an attached MP4 into Postiz media storage.
- Support one connected YouTube channel first; it has the cleanest title/description mapping and resumable upload API.
- Add preview + explicit confirmation, idempotency keys, and status polling.

### Phase 2 — platform-complete UI

- Add Instagram caption mapping and async container status.
- Add the full TikTok creator-info-driven consent form; do not launch TikTok through a text-only shortcut that omits its mandatory controls.
- Add multi-platform validation before confirmation, showing any incompatible duration/codec/size or privacy combination.
- Add signed media URLs on a verified Postiz domain and a media retention/deletion policy.

### Phase 3 — review and public launch

- Verify the exact production credentials, scopes, redirects, platform approvals/audits, quotas, and verified media domains.
- Prepare privacy/terms/support pages, publisher verification, demo account, five positive and three negative cases, and the walkthrough video.
- Test duplicate prevention, expired file URLs, revoked channels, upload timeout, platform moderation, partial multi-platform success, and cancellation.
- Submit the plugin package and remote MCP server for OpenAI review, then publish after approval.

## Go/no-go assessment

**Go**, with a constrained first release. The strongest initial version is “upload one video, preview per-platform metadata, and publish/schedule to already connected Postiz channels.” Do not make “one conversational command silently posts everywhere” the product promise. OpenAI, TikTok, and YouTube all require a visible authorization boundary and meaningful final user control, and platform processing is asynchronous.

The largest technical unknown is not whether the social APIs can publish—they already can—but how reliably each supported ChatGPT surface hands off realistic video sizes. Build and test that transfer path before investing in directory polish. The largest review risk is TikTok UX compliance. The largest current repository gap is the mismatch between a consequential posting tool and its `destructiveHint: false` annotation, followed by the incomplete PKCE/resource-aware OAuth exchange.
