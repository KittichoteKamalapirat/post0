# Contributing to Post0

Thanks for helping make Post0 better. Bug reports, fixes, docs and ideas are all welcome.

## Before you start

- **Small changes** (a typo, a fix of a few lines, docs): open a pull request directly.
- **Larger changes** (new features, new platforms, behavior changes): [open an issue](https://github.com/KittichoteKamalapirat/post0/issues/new/choose) first, so we can agree on the approach before you spend time on it.
- Search the [issues](https://github.com/KittichoteKamalapirat/post0/issues) and [pull requests](https://github.com/KittichoteKamalapirat/post0/pulls) first, so two people don't build the same thing.
- Security problems never go in a public issue. Follow the [security policy](SECURITY.md).

## Finding something to work on

- Issues labelled [`good first issue`](https://github.com/KittichoteKamalapirat/post0/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) are small and well described. We don't assign them: the first pull request that meets the bar gets merged.
- For bigger issues labelled [`help wanted`](https://github.com/KittichoteKamalapirat/post0/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22help%20wanted%22), comment that you'd like to take it. Once it's assigned to you, open a draft pull request within a week, or say if you can't, so someone else can pick it up.
- Some areas need an issue and a maintainer's OK before any code, even for small changes: billing and payment webhooks, Temporal workflows, the YouTube compliance code, and sign-in.

## Other ways to help

You don't need to write code to help:

- **Report bugs** with the platform, the steps and a screenshot. Bugs that only happen on one platform are the hardest for us to find.
- **Test on your own accounts.** Try posting to a platform you use and tell us what broke or felt confusing.
- **Fix a translation.** The app's text lives in `libraries/react-shared-libraries/src/translation/locales`. Many languages were machine translated, so a native speaker's fix helps a lot.
- **Improve the docs**, including this guide, the README and the guides on post0.ai.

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

A pull request should make sense on its own to someone reading it months from now. Before you open one:

1. Keep it to one change, with no unrelated edits. Split unrelated fixes.
2. Fill in the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). The `# What kind of change does this PR introduce?` section needs real detail, and `# QA` needs numbered steps a reviewer can follow without asking you anything. "N/A" counts as no QA.
3. Link the issue with `Closes #123`, so it closes when the pull request merges.
4. Add before and after screenshots for any visible change, on desktop and on a phone width. A short screen recording is even better for a flow.
5. Review your own diff first, the way a reviewer would. Explain trade-offs and anything temporary.
6. Add a dependency only when you need it, and say why in the pull request.
7. Run the checks CI runs, from the repository root:

   ```bash
   pnpm lint
   pnpm test
   node scripts/upstream-brand.mjs
   ```

8. Never commit secrets, `.env` files, access tokens or real user data. Secret scanning and push protection are on.

### Using AI

AI-assisted contributions are welcome. Post0 itself is built with AI coding agents. The rules:

- You have read, understood and tested every line you submit, and you can answer questions about it.
- Say in the pull request how you used AI, in one line.
- Write the issue, the pull request description and your replies to reviewers in your own words. Short and plain beats long and generated.
- Low-effort, mass-generated pull requests are closed without review.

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
