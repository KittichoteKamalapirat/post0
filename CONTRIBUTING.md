# Contributing to Post0

Thanks for helping make Post0 better. Bug reports, fixes, docs and ideas are all welcome.

## Before you start

- **Small changes** (typos, small bug fixes, docs): open a pull request directly.
- **Larger changes** (new features, new platforms, behavior changes): [open an issue](https://github.com/KittichoteKamalapirat/post0/issues/new/choose) first, so we can agree on the approach before you spend time on it.
- Looking for something to pick up? Try an issue labelled [`good first issue`](https://github.com/KittichoteKamalapirat/post0/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) or [`help wanted`](https://github.com/KittichoteKamalapirat/post0/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22help%20wanted%22). Comment on it so nobody else works on it at the same time.
- Security problems never go in a public issue. Follow the [security policy](SECURITY.md).

## Development setup

You need Node.js 22, pnpm 10 and Docker. Use pnpm only, never npm or yarn.

```bash
git clone https://github.com/<you>/post0.git
cd post0
cp .env.example .env
docker compose -f docker-compose.dev.yaml up -d   # Postgres, Redis, Temporal
pnpm install
pnpm run prisma-migrate
pnpm dev
```

The web app runs on `http://localhost:4200` and the API on `http://localhost:3000`.

| Folder | What it is |
| --- | --- |
| `apps/frontend` | Web app and marketing site |
| `apps/backend` | REST API, public API and MCP server (NestJS) |
| `apps/orchestrator` | Temporal workflows and activities (NestJS) |
| `apps/ios` | Post0 for iPhone (SwiftUI, open `apps/ios/Post0.xcodeproj`) |
| `libraries` | Shared server code, platform providers, Prisma schema |

## Branches

- `develop` is where new work lands. **Open your pull request against `develop`**, not `main`.
- `main` is what runs on post0.ai. The maintainer promotes `develop` to `main` after testing it on dev.post0.ai.
- Name your branch after the change, for example `fix/threads-caption-limit` or `feat/bluesky-provider`.

## Commits and pull request titles

Write titles as a short sentence in plain English that says what changed for the user, in the imperative:

- `Show video stills on the calendar instead of loading each video`
- `Fix TikTok reconnect when the token has expired`
- `Add blog post: Instagram Reels vs posts`

A prefix for the area is fine when it helps (`Homepage: ...`, `iOS: ...`, `n8n node: ...`). Pull requests are squash-merged, so the title becomes the commit on `develop`.

## Pull requests

1. Keep each pull request to one change. Split unrelated fixes.
2. Fill in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). The `# What kind of change does this PR introduce?` section needs real detail, and `# QA` needs numbered steps a reviewer can follow without asking you anything. "N/A" counts as no QA.
3. Add before and after screenshots for any visible change, on desktop and on a phone width.
4. Run the checks CI runs, from the repository root:

   ```bash
   pnpm lint
   pnpm test
   node scripts/upstream-brand.mjs
   ```

5. Never commit secrets, `.env` files, access tokens or real user data. Secret scanning and push protection are on.

AI-assisted contributions are welcome, as long as you have read, understood and tested every line you submit.

## Code conventions

The full rules are in [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md). The ones reviewers check most often:

- **Backend layers.** Go through DTO, controller, service, repository (or controller, manager, service, repository). No shortcuts. Most server logic belongs in `libraries/nestjs-libraries`.
- **Database.** Use Prisma, never raw SQL. Every `schema.prisma` change ships with a migration in the same pull request (`pnpm run prisma-migrate-create --name <change>`), and you review the SQL. See [database migrations](docs/architecture/database-migrations.md).
- **Temporal workflows.** Never edit a workflow or change an activity's parameters once it is on `main`. Add a new versioned workflow or activity and point the callers at it.
- **Platforms stay generic.** No `if (facebook)` in shared code. Add a method to the provider interface, call it generically, and implement it in the provider.
- **Credentials.** Never return a raw `Integration` or `User` row from a controller. Select only the fields the caller needs.
- **Payment webhooks.** Code called from Stripe or RevenueCat webhooks must never throw. Catch and log failures.
- **Frontend.** Fetch with SWR through `useFetch`, one hook per request. Write native components instead of adding UI packages from npm. Use the colors in `apps/frontend/src/app/colors.scss` and the existing components in `apps/frontend/src/components/ui`.
- **YouTube API rules.** Render platform icons through `PlatformIcon`, and never shrink the YouTube icon below 20px or recolor it. Post0 passed a Google audit and these rules keep its access. See [the audit notes](docs/operations/youtube-api-audit-2026-11.md).

## Adding a platform

Open an issue first. A new platform needs a provider in `libraries/nestjs-libraries/src/integrations/social`, an entry in `POST0_PLATFORM_IDENTIFIERS`, an icon in `apps/frontend/public/icons/platforms`, and a check of the site, MCP tools and the iPhone app's `Provider` list. Say in the issue whether the platform's API needs an app review, because that decides when it can go live on post0.ai.

## License

Post0 is licensed under the [GNU AGPL-3.0](LICENSE). By submitting a contribution, you agree that it is licensed under the same terms.

## Code of conduct

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md). Be kind, assume good intent, and keep feedback about the code.
