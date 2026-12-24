# Self-hosting Post0

This guide is written for people and for AI agents. If you use an AI coding agent (Claude Code, Codex, Cursor and others), give it the prompt in [Set it up with an AI agent](#set-it-up-with-an-ai-agent) and it will walk you through every step.

> **Not a developer?** [post0.ai](https://post0.ai) runs this same code for you, with every platform already approved. Self-hosting is free, but you have to register your own developer app on each social platform, and some of them review apps for weeks.

## What you are running

Post0 is one Docker image plus five supporting services:

| Service | Image | Why it's needed |
| --- | --- | --- |
| Post0 | `ghcr.io/kittichotekamalapirat/post0-selfhost:latest` | Web app, API and the publishing worker, on port 5000 |
| Postgres | `postgres:17-alpine` | Your accounts, channels and posts |
| Redis | `redis:7.2` | Caching and rate limits |
| Temporal | `temporalio/auto-setup:1.28.1` | Runs scheduled posts at the right time, with retries |
| Temporal Postgres | `postgres:16` | Temporal's own database |
| Elasticsearch | `elasticsearch:7.17.27` | Temporal's search index. Post0 doesn't start without it, because it registers more search fields than Temporal allows on Postgres alone |

Plan for about 4 GB of RAM in total. The Post0 image is large (about 7 GB), so the first start takes a few minutes while it downloads.

## Pick where to host it

| Option | Best for | Rough cost | Effort |
| --- | --- | --- | --- |
| **Railway** | Beginners. No server to manage, HTTPS and a domain are set up for you | Usage based, from Railway's Hobby plan | Lowest |
| **Coolify or Dokploy on a VPS** | The lowest monthly cost, if you're happy to rent a server | A small VPS, for example Hetzner | Medium |
| **Docker Compose on any server** | People who already run servers | Your server | Medium |

Vercel and Netlify can't run Post0, because it needs an always-on worker and Temporal.

## Option 1: Railway

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/post0)

1. Click **Deploy on Railway** and sign in. The template creates all six services from the table above, with every setting filled in.
2. Click **Deploy** and wait about five minutes. Temporal is the slowest, and Post0 restarts on its own until Temporal is ready.
3. Open the Post0 service's public URL and create your account. The first account can always sign up. Later sign-ups are off while `DISABLE_REGISTRATION` is `true`.
4. Add the developer keys for each platform you want as variables on the Post0 service. See [Connect your social platforms](#connect-your-social-platforms).

To build it by hand instead, create the six services in one Railway project and set the variables from [Required settings](#required-settings). Give the Post0 service a volume at `/uploads` and a public domain on port 5000.

## Option 2: Coolify or Dokploy

Both are free dashboards that run Docker Compose apps on your own VPS.

1. Rent a VPS with at least 4 GB of RAM and install [Coolify](https://coolify.io/docs/get-started/installation) or [Dokploy](https://docs.dokploy.com/docs/core/installation) on it.
2. Create a new **Docker Compose** app from this Git repository: `https://github.com/KittichoteKamalapirat/post0`, file `docker-compose.yaml`.
3. Set a domain for the `post0` service on port 5000. Both tools add HTTPS for you.
4. Change the settings in [Required settings](#required-settings), at least the URLs and `JWT_SECRET`.
5. Deploy, then open your domain and create your account.

## Option 3: Docker Compose

```bash
git clone https://github.com/KittichoteKamalapirat/post0.git
cd post0
# Edit docker-compose.yaml: set your URLs and a new JWT_SECRET
docker compose up -d
```

Open `http://localhost:4007` and create your account. The first start runs the database migrations, which takes about a minute.

## Required settings

| Variable | Example | Notes |
| --- | --- | --- |
| `MAIN_URL` | `https://post0.example.com` | Your public address |
| `FRONTEND_URL` | `https://post0.example.com` | Same as `MAIN_URL` |
| `NEXT_PUBLIC_BACKEND_URL` | `https://post0.example.com/api` | Your address plus `/api` |
| `JWT_SECRET` | a long random string | Generate one with `openssl rand -hex 32`. Keep it secret and don't change it later |
| `DATABASE_URL` | `postgresql://user:pass@postgres:5432/post0` | Points at the Postgres service |
| `REDIS_URL` | `redis://redis:6379` | Points at the Redis service |
| `TEMPORAL_ADDRESS` | `temporal:7233` | Points at the Temporal service |
| `BACKEND_INTERNAL_URL` | `http://localhost:3000` | Leave as is |
| `IS_GENERAL` | `true` | Leave as is |
| `STORAGE_PROVIDER` | `local` | Or `cloudflare` for R2, with the `CLOUDFLARE_*` settings |
| `POST0_ENABLED` | leave it unset | Only post0.ai sets it. It turns on the monthly video limit and paid plans |
| `UPLOAD_DIRECTORY` | `/uploads` | Mount a volume here, or uploads are lost on restart |
| `DISABLE_REGISTRATION` | `true` | The first account can still sign up. After that, nobody else can |

## Connect your social platforms

Each platform needs a developer app that you create in its portal. Put its keys in the settings, then use this callback (redirect) URL:

```
https://<your-domain>/integrations/social/<platform>
```

| Platform | Where to create the app | Settings | Callback ends in |
| --- | --- | --- | --- |
| TikTok | [developers.tiktok.com](https://developers.tiktok.com) | `TIKTOK_CLIENT_ID`, `TIKTOK_CLIENT_SECRET` | `/tiktok` |
| Instagram | [developers.facebook.com](https://developers.facebook.com) | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | `/instagram-standalone` |
| Facebook Pages | [developers.facebook.com](https://developers.facebook.com) | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | `/facebook` |
| Threads | [developers.facebook.com](https://developers.facebook.com) | `THREADS_APP_ID`, `THREADS_APP_SECRET` | `/threads` |
| YouTube | [console.cloud.google.com](https://console.cloud.google.com) | `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | `/youtube` |
| LinkedIn | [linkedin.com/developers](https://www.linkedin.com/developers/) | `LINKEDIN_PROFILE_CLIENT_ID`, `LINKEDIN_PROFILE_CLIENT_SECRET` | `/linkedin` |
| X | [developer.x.com](https://developer.x.com) | `X_API_KEY`, `X_API_SECRET` | `/x` |
| Pinterest | [developers.pinterest.com](https://developers.pinterest.com) | `PINTEREST_CLIENT_ID`, `PINTEREST_CLIENT_SECRET` | `/pinterest` |

Good to know before you start:

- **TikTok** lets an unreviewed app post only private videos. Public posting needs TikTok's Content Posting API audit.
- **Meta** (Instagram, Facebook, Threads) works right away for accounts you add as testers in your app. Anyone else needs Meta's App Review.
- **YouTube** gives new projects a small daily upload quota. Larger quotas need Google's review.

## Set it up with an AI agent

Copy this prompt into Claude Code, Codex, Cursor or another agent that can run commands. It reads this guide and does the setup with you.

```text
Help me self-host Post0, the open-source social media scheduler at
https://github.com/KittichoteKamalapirat/post0.

1. Read docs/self-hosting/README.md in that repository and follow it.
2. Use Railway unless I ask for something else. Start from the template at
   https://railway.com/deploy/post0. Use the Railway CLI or the Railway MCP
   server if you have one, and help me sign in if I'm not.
3. Ask me before anything that costs money.
4. Generate JWT_SECRET for me and never show it in the chat.
5. When the app is running, give me the link and help me create my account.
   Keep DISABLE_REGISTRATION=true so nobody else can sign up.
6. Ask which social platforms I want. For each one, one at a time, tell me
   where to create the developer app, which fields to fill in and the exact
   callback URL to paste, then add the keys for me.
7. Explain anything technical in plain words. I'm not a developer.
```

## Updating

- **Railway:** the Post0 service updates when a new `post0-selfhost:latest` image is published, if image auto-updates are on. You can also redeploy it from the dashboard.
- **Compose, Coolify, Dokploy:** pull the new image and restart. Migrations run on start.

Back up the Postgres volume before updating.

## Troubleshooting

- **The page loads but sign-in fails:** check that `FRONTEND_URL` and `NEXT_PUBLIC_BACKEND_URL` match the address in your browser, including `https`.
- **Posts stay scheduled and never publish:** Temporal or Elasticsearch isn't running. Check those services' logs first.
- **A platform says the redirect URL is wrong:** the callback in its portal must match `https://<your-domain>/integrations/social/<platform>` exactly.
- **Uploads disappear after a restart:** mount a volume at `/uploads`, or switch to Cloudflare R2.

Still stuck? [Open an issue](https://github.com/KittichoteKamalapirat/post0/issues/new/choose) and choose "My self-hosted copy".
