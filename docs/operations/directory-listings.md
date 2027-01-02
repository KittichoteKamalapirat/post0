# Directory listings: Post0

Where Post0 is listed (or not) in SaaS launch directories and MCP server directories. Update the row whenever a status changes. Last updated 2027-01-02.

Piiman keeps the same tracker in the private yurucook repo (`docs/growth/directories.md`).

## SaaS and launch directories

| Directory | Status | Cost | Notes |
|---|---|---|---|
| AlternativeTo | Queued entry with pricing and screenshots, final save not done | Free | Waiting on Shane's "submit both" (Post0 + Piiman). |
| SaaSHub | Shane is doing it himself | Free | |
| Uneed | In the free launch queue for 22 Apr 2027 | Free queue, $19.99 fast-track | |
| Fazier | Not done | Free with 3 comments + badge, else $29 | |
| Microlaunch | Skipped | No free launch any more | |
| Product Hunt | Later | Free | |

## MCP server directories

MCP server: `https://post0.ai/api/mcp-oauth-dynamic` (streamable HTTP, OAuth with dynamic client registration). Docs page: https://post0.ai/mcp.

| Directory | Status | Cost | Notes |
|---|---|---|---|
| Official MCP Registry | Live as `ai.post0/post0` v1.0.0 (2026-12-20), links this repo | Free | DNS proof on post0.ai (TXT in Cloudflare). Feeds most directories below. |
| mcptry.com | Should appear from the registry | Free | Health-checked on a schedule. |
| Glama | Submitted as a hosted endpoint 2026-12-20, in review | Free ($49/mo boost) | Shane has a Glama account. |
| mcpservers.org | Submitted 2026-12-20, free review (up to 2 weeks) | Free ($39 fast) | Notifications go to hello@piiman.app. |
| mcp.directory | Submitted from this repo 2026-12-20, "live within 24 hours" | Free | |
| Claude connectors directory | Live at claude.ai/directory/connectors/post0 with the Community label (seen 2027-01-02) | Free | Set the listing's icon by hand: the favicon Google keeps for post0.ai is still the old hand logo. |
| Claude plugin directory | Package in `plugins/post0-claude`, not submitted (2027-01-02) | Free | Submitted from this repo, folder `plugins/post0-claude`, branch `develop`. Raise `version` in its `plugin.json` with every change. The public page claude.com/marketplace/plugins listed only verified plugins and connectors on 2027-01-02. |
| ChatGPT app directory | Check status in platform.openai.com | Free | The ChatGPT tool set is frozen; see AGENTS.md. |

## Traffic tracking

Web signups keep the `ref`, `utm_source` and first referrer through `UtmSaver` and PostHog. The pricing page's App Store button carries the source as an App Store `ct` campaign (`web_<source>`), see PR #217. Production post0.ai does not send PostHog events yet: the `POSTHOG_KEY` env var is not set there.

## How the official MCP Registry listing works

- Publishing uses `mcp-publisher` from [modelcontextprotocol/registry](https://github.com/modelcontextprotocol/registry/releases) with DNS ownership proof. A `v=MCPv1; k=ed25519; p=...` TXT record sits on the root domain, and the matching private key is kept outside this repository.
- To update a listing: bump `version` in the server.json, run `mcp-publisher login dns --domain <domain> --private-key-file <key.hex>`, then `mcp-publisher publish`.
- mcptry.com, Glama, API Tracker and (probably) mcp.directory copy listings from the registry by themselves. PulseMCP says it will too once it reopens submissions.
- Check a listing: `curl "https://registry.modelcontextprotocol.io/v0/servers?search=<name>"`.

## Skipped MCP directories (as of 2026-12-20)

| Directory | Why skipped |
|---|---|
| MCP Market (mcpmarket.com) | Remote servers cost $69, GitHub-repo listings $29. No free option left on the form. |
| mcp.so | $69 or $99 one-time for every listing type. |
| awesome-mcp-servers (GitHub) | Needs a public repo and a Glama score badge first. |
| Smithery | Hosting proxy shut down 31 Oct 2026; directory now run by Arcade.dev. |
| PulseMCP | New submissions paused; should pick up registry entries later. |
| LobeHub | Needs its own sign-in and CLI; low impact. |
