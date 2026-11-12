# Contributing to Post0

Thanks for your interest in Post0! Bug reports, fixes, docs improvements and ideas are all welcome.

## Before you start

- **Small changes** (typos, small bug fixes, dependency bumps): open a pull request directly.
- **Larger changes** (new features, new providers, behavior changes): open an issue first so we can agree on the approach before you spend time on it.

Post0 is a fork of [Postiz](https://github.com/gitroomhq/postiz-app). If your fix applies to code shared with upstream, consider contributing it to Postiz as well so everyone benefits.

## Development setup

Post0 is a pnpm monorepo:

- `apps/backend`: API (NestJS)
- `apps/orchestrator`: background jobs and Temporal workflows (NestJS)
- `apps/frontend`: web app and marketing site
- `libraries/`: shared server and frontend code

Copy `.env.example` to `.env`, then:

```bash
pnpm install
docker compose -f docker-compose.dev.yaml up -d
pnpm dev
```

Use pnpm only, and run linting from the repository root. The upstream [Postiz developer guide](https://docs.postiz.com/developer-guide) is still a good reference for the overall architecture.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep each pull request focused on one change.
3. Fill in the pull request template, including real QA steps a reviewer can follow.
4. Make sure lint and tests pass.

AI-assisted contributions are fine, as long as you have read, understood and tested the change you submit.

## License

Post0 is licensed under the [GNU AGPL-3.0](./LICENSE). By submitting a contribution, you agree that it is licensed under the same terms.

## Code of conduct

Please follow our [Code of Conduct](./CODE_OF_CONDUCT.md).
