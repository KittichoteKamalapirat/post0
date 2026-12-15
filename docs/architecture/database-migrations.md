# Database migrations

Post0 changes its database with Prisma Migrate. Every boot runs `pnpm run prisma-migrate` (`var/docker/prisma-migrate.sh`), which runs `prisma migrate deploy`: it applies the SQL files in `libraries/nestjs-libraries/src/database/prisma/migrations/` that the database has not run yet, records them in the `_prisma_migrations` table, and does nothing else.

Before November 2026 the boot ran `prisma db push --accept-data-loss`. That compared the database with `schema.prisma` and dropped every table and column it did not know about. On Nov 8, 2026 it took prod down by dropping and re-adding Mastra's columns until `mastra_ai_spans` hit Postgres's 1,600-column limit. Do not bring `--accept-data-loss` back, and do not run `db push` or `prisma-reset` against prod or dev (dev.post0.ai); they are for a local database only.

## Changing the schema

1. Edit `schema.prisma`.
2. With `DATABASE_URL` pointing at a local Postgres (for example `docker-compose.dev.yaml`), run `pnpm run prisma-migrate-create --name <short_change_name>`. Prisma writes `migrations/<timestamp>_<name>/migration.sql` without applying it.
3. Read the SQL. Prisma writes a `DROP` or a `NOT NULL` column without a default whenever the schema says so, and that runs against every existing row in prod. Edit it by hand if it needs a backfill or a safer order.
4. Commit `schema.prisma` and the migration folder together. The `migrations` job in `.github/workflows/migrations.yml` fails when the migrations do not produce exactly `schema.prisma`.

Give it a timestamp later than every migration already on `develop` (rename the folder after a rebase if needed): `migrate deploy` runs them in name order. The next deploy applies it. Never edit a migration that is already on `develop` or `main`: databases that ran it will not run it again, so add a new one.

## The baseline

`20261113000000_baseline` creates the whole schema as it was on Nov 13, 2026. It replaced five hand-written migrations that `db push` had already applied (they are in git history). A fresh database runs the baseline and everything after it.

Prod and dev were created by `db push` and have no migration history, so `migrate deploy` refuses them with `P3005`. On that first boot the script:

1. runs `prisma db push` once, **without** `--accept-data-loss`, to bring the database in line with `schema.prisma` (it stops instead of dropping data);
2. marks every migration folder as applied with `prisma migrate resolve --applied`;
3. runs `migrate deploy`, which has nothing left to do.

After that, `_prisma_migrations` exists and every boot is a plain `migrate deploy`.

If the database already matches an older migration and a newer one does more than change the schema (a backfill, or a drop that `db push` would refuse as data loss), set `PRISMA_BASELINE_THROUGH` to the name of the last migration it matches before that first boot. The script then marks the migrations up to it as applied and lets `migrate deploy` run the rest with their own SQL, instead of running `db push`. Prod, which runs `main`'s `schema.prisma` through `db push`, matches `20261201120000_oauth_refresh_tokens` until develop is merged into main. The variable does nothing once the database has a migration history, so it can be removed after that boot.

## Mastra tables

Mastra (`@mastra/pg`) creates and alters its own tables in the `mastra` Postgres schema. Prisma only manages `public`, so migrations never touch them. `prisma-move-mastra` still runs before migrations to move any old `public.mastra_*` tables there.

## When a boot fails on migrations

The container exits and the logs show the Prisma error. Common cases:

- `P3005` followed by a data-loss warning: the database has a column or table that `schema.prisma` lacks. Find out what holds data there before changing anything.
- `P3009` (a failed migration is recorded): fix the cause, then mark it with `prisma migrate resolve --rolled-back <name>` or `--applied <name>` and redeploy. See https://pris.ly/d/migrate-resolve.
