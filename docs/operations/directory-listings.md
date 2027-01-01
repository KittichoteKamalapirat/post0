# Directory listings: Post0 and Launchcoco

Where Post0 and Launchcoco are listed (or not) in SaaS launch directories and MCP server directories. Update the row whenever a status changes. Last updated 2027-01-01.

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
| Claude connectors directory | Check status in claude.ai/directory/manage | Free | |
| ChatGPT app directory | Check status in platform.openai.com | Free | The ChatGPT tool set is frozen; see AGENTS.md. |

## MCP server directories: Launchcoco

MCP server: `https://launchcoco.com/api/mcp-launchcoco` (streamable HTTP, OAuth with dynamic client registration). Docs page: https://launchcoco.com/connect. The OpenAI package is in `plugins/launchcoco`.

| Directory | Status | Cost | Notes |
|---|---|---|---|
| Official MCP Registry | Live as `com.launchcoco/launchcoco` v1.0.0 (2027-01-01) | Free | DNS proof on launchcoco.com (TXT in Namecheap). To update it with a new key, replace that TXT record. |
| mcpservers.org | Submitted 2027-01-01, free review (up to 2 weeks) | Free ($39 fast) | Replies go to hello@post0.ai. |
| mcptry.com, Glama, mcp.directory | Should appear from the registry | Free | mcp.directory's own form takes a repository, and this one is already listed there as Post0. |
| Claude connectors directory | Not submitted yet (2027-01-01) | Free | claude.ai/directory/manage |
| ChatGPT plugin directory (and Codex) | Not submitted yet (2027-01-01) | Free | platform.openai.com/plugins |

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
