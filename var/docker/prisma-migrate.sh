#!/bin/sh
# Applies database migrations on boot with `prisma migrate deploy`.
#
# Migrate deploy only runs the SQL files in prisma/migrations, so unlike the
# old `prisma db push --accept-data-loss` it never drops a table or column that
# schema.prisma does not mention.
#
# Databases created by db push have no migration history, and migrate deploy
# refuses them with P3005. The first boot on such a database brings it in line
# with schema.prisma once with db push (without --accept-data-loss, so it stops
# instead of losing data) and records every migration as applied. CI checks
# that the migrations produce exactly schema.prisma, so that is what they would
# have built. Later boots only run new migrations.
set -e

SCHEMA=./libraries/nestjs-libraries/src/database/prisma/schema.prisma
MIGRATIONS=./libraries/nestjs-libraries/src/database/prisma/migrations
PRISMA="pnpm dlx prisma@6.5.0"

if output=$($PRISMA migrate deploy --schema "$SCHEMA" 2>&1); then
  echo "$output"
  exit 0
fi
echo "$output"

case "$output" in
  *P3005*) ;;
  *) exit 1 ;;
esac

echo "Database has no migration history. Baselining it once."
$PRISMA db push --skip-generate --schema "$SCHEMA"
for dir in "$MIGRATIONS"/*/; do
  $PRISMA migrate resolve --applied "$(basename "$dir")" --schema "$SCHEMA"
done
$PRISMA migrate deploy --schema "$SCHEMA"
