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
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#built-on-postiz">Built on Postiz</a>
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
    <td width="50%" valign="top"><strong>One upload, every channel</strong><br>Send one video to TikTok, Instagram Reels and YouTube Shorts.</td>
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

## Built on Postiz

Post0 is a fork of [Postiz](https://github.com/gitroomhq/postiz-app), the open-source social media scheduler built by [Gitroom](https://github.com/gitroomhq) and its contributors. Most of the scheduling engine, the provider integrations and the workflow layer come from their work. We keep in sync with upstream and are grateful for it.

Post0 is an independent project. It is not affiliated with or endorsed by Postiz or Gitroom.

## Maintainers

Operators of the post0.ai deployment should read the [Railway deployment runbook](docs/operations/railway-ghcr.md).

## License

Post0 is released under the [GNU AGPL v3.0](LICENSE), the same license as Postiz. If you run a modified version as a network service, the AGPL asks you to share your source with its users.

<br>

<p align="center"><sub>Made in Thailand · <a href="https://post0.ai">post0.ai</a> · <a href="mailto:hello@post0.ai">hello@post0.ai</a></sub></p>
