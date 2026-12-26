# Post0 ChatGPT plugin

This directory is the portable submission package for the Post0 ChatGPT
plugin. The public MCP endpoint is:

```text
https://post0.ai/api/mcp-oauth-chatgpt
```

For the private ChatGPT installation, `.app.json` binds the package to the
registered Post0 app so ChatGPT can manage OAuth connections and connected
accounts. Keep the portable `mcp.json` endpoint as the source of truth for
clients that support direct remote MCP connections.

ChatGPT can identify the connected account, list channels, inspect publishing
requirements, and create drafts, scheduled posts, or immediate posts. Use the
video or photo tool where supported. For Pinterest, use the dedicated Pin tool
with a board ID from `inspectPost0Channel` and an image or video. Video Pins also require a cover image.

The server filters connected channels through `POST0_PLATFORM_IDENTIFIERS`
and each provider's `isConnectable()` check. The supported platforms are
Instagram, TikTok, YouTube, Facebook Pages, Threads, LinkedIn, X, and Pinterest.
Use `listPost0Channels` to see which channels the account has connected and
check the disabled flag before posting.

`openPost0Home` opens the Post0 home (connected channels, the next 30 days
and the last 7 days) as an MCP App at `ui://post0/home`. Its
`openai/ui` global entrypoint adds Post0 to the ChatGPT sidebar, which opens
it fullscreen with `{}` as the input.

Clients on the public MCP URL also get `listPost0Inspiration`,
`savePost0Inspiration` and `updatePost0Inspiration` for saved video links. The
ChatGPT app keeps its reviewed tool set, so it does not have them.

## Production setup

1. Deploy the Prisma migration in
   `libraries/nestjs-libraries/src/database/prisma/migrations/20261003090000_bind_oauth_authorization_code`.
2. Deploy the backend and frontend from the same revision. In production,
   `NEXT_PUBLIC_BACKEND_URL` must be `https://post0.ai/api` and `FRONTEND_URL`
   must be `https://post0.ai` (or their exact deployment equivalents).
3. Configure either Cloudflare R2 or local upload storage. The MCP file path
   streams images and videos into the configured Post0 storage provider.
4. In Post0's developer settings, create the one static OAuth application for
   the ChatGPT listing. Use the exact callback URL supplied by the ChatGPT
   submission UI. Copy the client secret at creation time and store it only in
   the ChatGPT publisher configuration or the deployment secret manager.
5. Configure the listing with `plugin.json` and `mcp.json`, then exercise all
   positive and negative review cases included in `plugin.json`.

Configure credentials, redirect URLs, and required scopes for each enabled
provider in the deployment environment. Pinterest defaults to enabled with credentials unless
`PINTEREST_ENABLED=false`. Keep access tokens, OAuth client secrets, and test
credentials out of this directory.

## Verification

From the repository root:

```bash
node plugins/post0/scripts/validate.mjs
pnpm prisma-generate
pnpm build:backend
pnpm build:frontend
```

After deployment, verify that an unauthenticated request to the MCP endpoint
returns a `401` with a `WWW-Authenticate` header whose `resource_metadata`
points at the Post0 protected-resource document. Complete the OAuth flow in
ChatGPT, then run the five positive and three negative review prompts from
`plugin.json`.
