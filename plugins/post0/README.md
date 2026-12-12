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

The endpoint exposes one authenticated profile tool plus publishing tools:
list connected Post0 channels, inspect one channel's publishing requirements,
create a video post (with optional cover and first comment), create a photo or
carousel post, and create a Pinterest Pin. The profile tool lets ChatGPT label and
manage each connected Post0 account without exposing credentials. The server
enforces the Instagram, TikTok, and YouTube allowlist independently of the
tool descriptions.

## Production setup

1. Deploy the Prisma migration in
   `libraries/nestjs-libraries/src/database/prisma/migrations/20261003090000_bind_oauth_authorization_code`.
2. Deploy the backend and frontend from the same revision. In production,
   `NEXT_PUBLIC_BACKEND_URL` must be `https://post0.ai/api` and `FRONTEND_URL`
   must be `https://post0.ai` (or their exact deployment equivalents).
3. Configure either Cloudflare R2 or local upload storage. The MCP file path
   streams MP4 data into the configured Post0 storage provider.
4. In Post0's developer settings, create the one static OAuth application for
   the ChatGPT listing. Use the exact callback URL supplied by the ChatGPT
   submission UI. Copy the client secret at creation time and store it only in
   the ChatGPT publisher configuration or the deployment secret manager.
5. Configure the listing with `plugin.json` and `mcp.json`, then exercise all
   positive and negative review cases included in `plugin.json`.

The existing Meta, TikTok, and Google application credentials and redirect
URLs must be present in the deployment environment. Do not add provider access
tokens, OAuth client secrets, or test-account credentials to this directory.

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
