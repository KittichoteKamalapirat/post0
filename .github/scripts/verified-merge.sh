#!/usr/bin/env bash
# Only reuse a successful PR run for this exact develop merge. Missing evidence
# (expired artifact, API failure, direct push, changed base) means run the tests.
set -euo pipefail
repo="repos/$GITHUB_REPOSITORY"
head=$(gh api "$repo/commits/$GITHUB_SHA/pulls" --jq \
  ".[] | select(.merged_at and .base.ref == \"develop\" and .merge_commit_sha == \"$GITHUB_SHA\") | .head.sha")
[[ "$head" =~ ^[0-9a-f]{40}$ ]] || exit 0
run=$(gh api "$repo/actions/workflows/build.yml/runs?event=pull_request&head_sha=$head&per_page=1" \
  --jq '.workflow_runs[0] | select(.conclusion == "success") | .id')
[[ "$run" =~ ^[0-9]+$ ]] || exit 0
tree=$(git rev-parse 'HEAD^{tree}')
# The artifact name records the PR merge tree, not just the feature branch.
# Never download or execute anything produced by a PR.
match=$(gh api "$repo/actions/runs/$run/artifacts" \
  --jq ".artifacts[] | select(.expired == false and .name == \"tested-$tree\") | .id")
[[ "$match" =~ ^[0-9]+$ ]] || exit 0
echo "Reusing successful Build run $run for tree $tree"
echo "verified=true" >> "$GITHUB_OUTPUT"
