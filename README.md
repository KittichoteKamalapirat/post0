<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/header-dark.svg">
    <img alt="Post0. Post one video to TikTok, Reels and Shorts, now or later." src=".github/brand/header-light.svg">
  </picture>
</p>

<p align="center">
  <a href="https://post0.ai">Website</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://post0.ai/pricing">Pricing</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#run-it-yourself">Run it yourself</a>
</p>

<br>

Post0 is an open-source publishing tool for solo creators. Choose a short video once, check what each platform needs, then publish it now or schedule it for later. Post0 shows you the result on every channel, so you never upload the same clip three times.

<br>

<table>
  <tr>
    <td width="50%" valign="top"><strong>Use Post0 hosted</strong><br>Sign up at <a href="https://post0.ai">post0.ai</a> and start posting. No servers and no setup.</td>
    <td width="50%" valign="top"><strong>Host it yourself</strong><br>Run the full stack on your own machine or server. Free and open source, see <a href="#run-it-yourself">Run it yourself</a>.</td>
  </tr>
</table>

<br>

## What it does

<table>
  <tr>
    <td width="50%" valign="top"><strong>One upload, every channel</strong><br>Publish to multiple connected accounts with one upload.</td>
    <td width="50%" valign="top"><strong>Review before it goes out</strong><br>Captions, privacy and platform options stay visible per channel.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><strong>Now or later</strong><br>Publish right away or pick a time. A durable queue does the rest.</td>
    <td width="50%" valign="top"><strong>Clear results</strong><br>See what happened on each destination, with links to the live posts.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><strong>Works with your AI assistant</strong><br>An MCP server lets ChatGPT, Claude and other clients prepare posts.</td>
    <td width="50%" valign="top"><strong>Yours to host</strong><br>Run the whole stack on your own infrastructure under the AGPL.</td>
  </tr>
</table>

<br>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/platforms-dark.svg">
    <img alt="TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X" src=".github/brand/platforms-light.svg" width="640">
  </picture>
</p>

<br>

The web app, iPhone app and MCP support TikTok, Instagram, YouTube, Facebook Pages, Threads, LinkedIn, X and Pinterest. Post0 has Pinterest Standard access. Configure `PINTEREST_CLIENT_ID`, `PINTEREST_CLIENT_SECRET` and the OAuth callback `${FRONTEND_URL}/integrations/social/pinterest`. Pinterest defaults to production when configured. Set `PINTEREST_ENABLED=false` to disable new connections or `PINTEREST_API_ENV=sandbox` for sandbox testing.

## Free slideshow skill for AI agents

[`post0-slideshow`](skills/post0-slideshow/SKILL.md) lets Claude Code, Codex and other agents turn one idea into a photo slideshow, write the captions and save it as a draft in Post0. Connect the [Post0 MCP server](https://post0.ai/mcp), then install it:

```bash
npx skills add KittichoteKamalapirat/post0 --skill post0-slideshow
```

## Run it yourself

Prefer not to manage servers? [post0.ai](https://post0.ai) runs everything for you. To host it yourself, you need Node.js 22, pnpm 10 and Docker.

```bash
git clone https://github.com/KittichoteKamalapirat/post0.git
cd post0
cp .env.example .env              # fill in the values you need
docker compose -f docker-compose.dev.yaml up -d   # Postgres, Redis, Temporal
pnpm install
pnpm run prisma-db-push
pnpm dev
```

The web app runs on `http://localhost:4200` and the API on `http://localhost:3000`.

<sub>Next.js · NestJS · Prisma + PostgreSQL · Temporal · Redis · pnpm workspaces</sub>

<br>

## Maintainers

Operators of the post0.ai deployment should read the [Railway deployment runbook](docs/operations/railway-ghcr.md).

## License

Post0 is released under the [GNU AGPL v3.0](LICENSE). If you run a modified version as a network service, the AGPL asks you to share your source with its users.

<br>

<p align="center"><sub>Made in Thailand · <a href="https://post0.ai">post0.ai</a> · <a href="mailto:hello@post0.ai">hello@post0.ai</a></sub></p>
