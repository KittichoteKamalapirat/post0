<p align="center">
  <a href="https://post0.ai">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/brand/header-dark.svg">
      <img alt="Post0. Post one video to TikTok, Reels and Shorts, now or later." src=".github/brand/header-light.svg">
    </picture>
  </a>
</p>

<h3 align="center">Open-source video scheduling for solo creators</h3>

<p align="center">
  Upload a short video once, check what each platform needs, then post it now or schedule it.<br>
  TikTok, Instagram Reels, YouTube Shorts and five more channels, from the web, your iPhone or your AI assistant.
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/KittichoteKamalapirat/post0?style=flat-square&color=111111&label=license" alt="License: AGPL-3.0"></a>
  <a href="https://github.com/KittichoteKamalapirat/post0/stargazers"><img src="https://img.shields.io/github/stars/KittichoteKamalapirat/post0?style=flat-square&color=111111" alt="GitHub stars"></a>
  <a href="https://github.com/KittichoteKamalapirat/post0/commits/develop"><img src="https://img.shields.io/github/last-commit/KittichoteKamalapirat/post0/develop?style=flat-square&color=111111&label=last%20commit" alt="Last commit"></a>
  <a href="https://github.com/KittichoteKamalapirat/post0/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22"><img src="https://img.shields.io/github/issues/KittichoteKamalapirat/post0/good%20first%20issue?style=flat-square&color=111111&label=good%20first%20issues" alt="Good first issues"></a>
</p>

<p align="center">
  <a href="https://post0.ai"><strong>Website</strong></a> ·
  <a href="#get-started"><strong>Get started</strong></a> ·
  <a href="#run-it-yourself"><strong>Self-host</strong></a> ·
  <a href="https://post0.ai/mcp"><strong>MCP</strong></a> ·
  <a href="./CONTRIBUTING.md"><strong>Contribute</strong></a>
</p>

<br>

<img src="apps/frontend/public/post0/screens/calendar.webp" alt="The Post0 week calendar with seven cooking videos scheduled to TikTok, Instagram and Threads, and the details of the next post." width="100%">

## What it does

<table>
  <tr>
    <td width="50%" valign="top"><strong>One upload, every channel</strong><br>Pick a video once and send it to every connected account. Post0 handles each platform's upload.</td>
    <td width="50%" valign="top"><strong>Checks before it goes out</strong><br>Captions, privacy, covers and platform options stay visible per channel, so nothing posts wrong.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Now or later</strong><br>Post right away or pick a time. A durable Temporal queue publishes it, even if you close the tab.</td>
    <td valign="top"><strong>Clear results</strong><br>See what happened on each channel, with links to the live posts and a retry when one fails.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Calendar and inspiration</strong><br>Plan the week on a calendar, and save videos you like as ideas for later.</td>
    <td valign="top"><strong>Photos and slideshows</strong><br>Post photo carousels too, with a first comment and a cover where the platform allows one.</td>
  </tr>
  <tr>
    <td valign="top"><strong>Works with your AI assistant</strong><br>An MCP server lets ChatGPT, Claude, Codex and Cursor upload, schedule and check posts.</td>
    <td valign="top"><strong>Yours to host</strong><br>Run the whole stack on your own server under the AGPL. Same code as post0.ai.</td>
  </tr>
</table>

## Post0 for iPhone

<p>
  <img src="apps/frontend/public/post0/iphone/compose.webp" alt="Choosing channels for a new post in the Post0 iPhone app." width="32%">
  <img src="apps/frontend/public/post0/iphone/calendar.webp" alt="The week calendar in the Post0 iPhone app." width="32%">
  <img src="apps/frontend/public/post0/iphone/results.webp" alt="Per-channel results for a published post in the Post0 iPhone app." width="32%">
</p>

<a href="https://apps.apple.com/app/apple-store/id6827444886?pt=125566149&ct=github_readme&mt=8"><img src="apps/frontend/public/post0/app-store-badge.svg" alt="Download on the App Store" height="44"></a>

The native SwiftUI app lives in [`apps/ios`](apps/ios) and talks to the same API as the web app.

## Supported platforms

<p>
  <a href="https://post0.ai/schedule/tiktok" title="TikTok"><img src="apps/frontend/public/icons/platforms/tiktok.png" alt="TikTok" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/instagram" title="Instagram"><img src="apps/frontend/public/icons/platforms/instagram.png" alt="Instagram" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/youtube" title="YouTube"><img src="apps/frontend/public/icons/platforms/youtube.svg" alt="YouTube" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/facebook" title="Facebook Pages"><img src="apps/frontend/public/icons/platforms/facebook.png" alt="Facebook Pages" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/threads" title="Threads"><img src="apps/frontend/public/icons/platforms/threads.png" alt="Threads" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/linkedin" title="LinkedIn"><img src="apps/frontend/public/icons/platforms/linkedin.png" alt="LinkedIn" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/x" title="X"><img src="apps/frontend/public/icons/platforms/x.png" alt="X" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/schedule/pinterest" title="Pinterest"><img src="apps/frontend/public/icons/platforms/pinterest.png" alt="Pinterest" width="36" height="36"></a>
</p>

TikTok, Instagram (Reels, posts and carousels), YouTube (Shorts and videos), Facebook Pages, Threads, LinkedIn, X and Pinterest work on the web, in the iPhone app and over MCP. Features vary by platform.

Self-hosting? Each platform needs its own developer app and OAuth callback at `${FRONTEND_URL}/integrations/social/<platform>`. The keys are listed in [`.env.example`](.env.example). For Pinterest, set `PINTEREST_CLIENT_ID` and `PINTEREST_CLIENT_SECRET`, `PINTEREST_ENABLED=false` to turn it off, or `PINTEREST_API_ENV=sandbox` for sandbox testing.

## AI assistants and automation

<p>
  <a href="https://post0.ai/mcp/chatgpt" title="ChatGPT"><img src=".github/agents/chatgpt.svg" alt="ChatGPT" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/mcp/claude" title="Claude"><img src=".github/agents/claude.svg" alt="Claude" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/mcp/claude-code" title="Claude Code"><img src=".github/agents/claude-code.svg" alt="Claude Code" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/mcp/codex" title="Codex"><img src=".github/agents/codex.svg" alt="Codex" width="36" height="36"></a>&nbsp;
  <a href="https://post0.ai/mcp/cursor" title="Cursor"><img src=".github/agents/cursor.svg" alt="Cursor" width="36" height="36"></a>
</p>

[Connect your assistant to the Post0 MCP server](https://post0.ai/mcp) and give it a task:

> Post this recipe video to TikTok and Reels tomorrow at 6 PM, and write a shorter caption for YouTube Shorts.

Post0 is also listed in the ChatGPT app directory. To build your own tools, use the [Node SDK](apps/sdk), the [CLI](integrations/cli) or the [n8n node](integrations/n8n).

### Free slideshow skill for AI agents

[`post0-slideshow`](skills/post0-slideshow/SKILL.md) lets Claude Code, Codex and other agents turn one idea into a photo slideshow, write the captions and save it as a draft in Post0. Connect the MCP server, then install it:

```bash
npx skills add KittichoteKamalapirat/post0 --skill post0-slideshow
```

## Get started

<table>
  <tr>
    <td width="33%" valign="top"><strong>Use post0.ai</strong><br>Sign up at <a href="https://post0.ai">post0.ai</a>. The free plan includes 5 videos a month on unlimited channels. <a href="https://post0.ai/pricing">See pricing</a>.</td>
    <td width="33%" valign="top"><strong>Use the iPhone app</strong><br>Get <a href="https://apps.apple.com/app/apple-store/id6827444886?pt=125566149&ct=github_readme&mt=8">Post0 on the App Store</a> and post from your phone.</td>
    <td width="33%" valign="top"><strong>Host it yourself</strong><br>Run the full stack on your own machine or server for free. See <a href="#run-it-yourself">Run it yourself</a>.</td>
  </tr>
</table>

## Run it yourself

You need Node.js 22, pnpm 10 and Docker.

```bash
git clone https://github.com/KittichoteKamalapirat/post0.git
cd post0
cp .env.example .env                              # fill in the values you need
docker compose -f docker-compose.dev.yaml up -d   # Postgres, Redis, Temporal
pnpm install
pnpm run prisma-migrate                           # apply database migrations
pnpm dev
```

The web app runs on `http://localhost:4200` and the API on `http://localhost:3000`. Add the developer keys for the platforms you want to connect to `.env`.

### What's in the repo

| Folder | What it is |
| --- | --- |
| [`apps/frontend`](apps/frontend) | Web app and marketing site (Next.js, Tailwind) |
| [`apps/backend`](apps/backend) | REST API, public API and MCP server (NestJS) |
| [`apps/orchestrator`](apps/orchestrator) | Temporal workflows that publish and refresh posts (NestJS) |
| [`apps/ios`](apps/ios) | Post0 for iPhone (SwiftUI) |
| [`libraries`](libraries) | Shared server code, platform providers and Prisma schema |
| [`apps/sdk`](apps/sdk), [`integrations`](integrations) | Node SDK, CLI and n8n node |
| [`plugins`](plugins), [`skills`](skills) | ChatGPT and Claude plugin, agent skills |

<sub>Next.js · NestJS · Prisma + PostgreSQL · Temporal · Redis · SwiftUI · pnpm workspaces</sub>

## Contributing

Bug reports, fixes and docs improvements are welcome. For a new feature or platform, [open an issue](https://github.com/KittichoteKamalapirat/post0/issues/new/choose) first so we can agree on the approach. Read the [contributing guide](CONTRIBUTING.md) before you send a pull request.

<a href="https://github.com/KittichoteKamalapirat/post0/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=KittichoteKamalapirat/post0" alt="Post0 contributors">
</a>

<a href="https://star-history.com/#KittichoteKamalapirat/post0&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=KittichoteKamalapirat/post0&type=Date&theme=dark">
    <img alt="Star history" src="https://api.star-history.com/svg?repos=KittichoteKamalapirat/post0&type=Date" width="100%">
  </picture>
</a>

## Behind Post0

<img src="apps/frontend/public/post0/shane.webp" alt="Shane" width="88" align="left">

Hi, I'm Shane. I build Post0 in Thailand for creators who post the same short video to three apps every day. If something takes too many taps, [open an issue](https://github.com/KittichoteKamalapirat/post0/issues) or email [hello@post0.ai](mailto:hello@post0.ai).

<br clear="left">

## License and security

Post0 is released under the [GNU AGPL v3.0](LICENSE). See [NOTICE](NOTICE) for the project it builds on. If you run a modified version as a network service, the AGPL asks you to share your source with its users.

Please report vulnerabilities privately, as described in the [security policy](SECURITY.md). Maintainers of the post0.ai deployment, see the [Railway runbook](docs/operations/railway-ghcr.md).

<br>

<p align="center"><sub>Made in Thailand · <a href="https://post0.ai">post0.ai</a> · <a href="mailto:hello@post0.ai">hello@post0.ai</a><br>Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc.</sub></p>
