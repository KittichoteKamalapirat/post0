#!/bin/sh
# Writes one branch per theme, design/theme-<name>, each a single commit on
# top of HEAD that applies that theme. Uses a scratch index, so the checkout,
# the real index and any uncommitted work stay as they are.
# Usage: sh branches.sh [name...]
set -eu
cd "$(git rev-parse --show-toplevel)"
here=apps/frontend/scripts/theme-preview
app=apps/frontend/src/app
names=${*:-$(node -e "import('./$here/themes.mjs').then((m) => console.log(Object.keys(m.themes).join(' ')))")}
base=$(git rev-parse HEAD)
index=$(mktemp)
trap 'rm -f "$index"' EXIT

for name in $names; do
  css=$(node -e "import('./$here/themes.mjs').then((m) => process.stdout.write(m.themeCss('$name')))")
  theme=$(printf '%s\n' "$css" | sed 's#^/\* \(.*\) \*/$#// \1#')
  global=$(git show "$base:$app/global.scss" | perl -pe "s#^\@use './design.scss';#\@use './design.scss';\n\@use './theme.scss';#")

  GIT_INDEX_FILE=$index git read-tree "$base"
  GIT_INDEX_FILE=$index git update-index --add --cacheinfo 100644 \
    "$(printf '%s\n' "$theme" | git hash-object -w --stdin)" "$app/theme.scss"
  GIT_INDEX_FILE=$index git update-index --cacheinfo 100644 \
    "$(printf '%s\n' "$global" | git hash-object -w --stdin)" "$app/global.scss"
  tree=$(GIT_INDEX_FILE=$index git write-tree)
  label=$(node -e "import('./$here/themes.mjs').then((m) => console.log(m.themes['$name'].label))")
  commit=$(git commit-tree "$tree" -p "$base" \
    -m "feat(frontend): try the $label theme from open-design" \
    -m "Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>")
  git branch -f "design/theme-$name" "$commit"
  echo "design/theme-$name $commit"
done
