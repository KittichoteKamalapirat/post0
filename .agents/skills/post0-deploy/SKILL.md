---
name: post0-deploy
description: Use for Post0 merges or pushes to main or develop, release checks, failed GitHub Actions deployments, and direct Railway deploys. Automatically fall back to Railway source builds for infrastructure failures and verify the live release.
---

# Post0 releases

Finish an authorized release in the same task. When GitHub cannot deliver it, deploy directly to the matching Railway environment without asking the user to repeat the request. This instruction applies to release work in an agent session. It does not authorize a merge, a promotion to another branch, or a deploy for a read-only investigation.

## Decide whether to upload

1. Identify the pushed branch and full commit SHA. Map `main` to production (`https://post0.ai`) and `develop` to develop (`https://dev.post0.ai`). Never deploy a PR head or local changes. Skip changes limited to iOS, docs, agent instructions, or other paths intentionally excluded by `.github/workflows/build-containers.yml`.
2. Check the exact push with `gh run list -R KittichoteKamalapirat/post0 --commit "$REV" --event push --json databaseId,workflowName,status,conclusion`. Inspect failing jobs and check-run annotations. Wait for in-progress runs. A cancelled superseded run or a delayed status alone is not a failure. Check Railway for a matching build or live release before retrying.
3. If the correct image was published, verify its digest or revision and the target tag before retrying a failed Railway trigger. The workflow deploys the service source (the GHCR tag) with `serviceInstanceDeployV2`. Never use `railway redeploy` for a release: it reruns the latest deployment, which after a direct upload is that old snapshot. If GitHub did not publish the image because of billing, quota, runner availability, registry outage, or other confirmed infrastructure failure, **automatically use the direct upload below**. If GitHub is unavailable, use the verified pushed ref and Railway state. Never blindly retry a deployment with an uncertain upload result.
4. Investigate actual test, compilation, migration or application failures and fix them before release. Run applicable skipped checks locally from the release tree (pnpm lint, pnpm test --runInBand, relevant migration validation on disposable PostgreSQL). Report any gaps. Respect required checks and release holds. Never reset production data.
5. Verify project `post0 (postiz)`, service `Postiz`, environment, and live deployment ID using Railway. Record the prior healthy deployment for recovery. Check for competing deploys or unrelated staged changes. Keep the existing image source, variables, domains and registry credentials intact.

## Upload a clean snapshot

From the repository root, set `BRANCH` and `REV` to the verified branch and 40-character SHA. Run this Bash block with those variables exported. Run with `DRY_RUN=1` to check packaging only. It uses the same Dockerfile and build arguments as GitHub without modifying the checkout.

```bash
set -euo pipefail
: "${BRANCH:?missing branch}" "${REV:?missing full SHA}"
case "$BRANCH" in
  main) environment=4ccc0bb0-be88-46e6-bb64-1d430807e791 ;;
  develop) environment=7fa017c9-f274-4057-9810-cb63b2257cb9 ;;
  *) echo 'Expected main or develop' >&2; exit 1 ;;
esac
repo=https://github.com/KittichoteKamalapirat/post0
[[ "$REV" =~ ^[0-9a-f]{40}$ ]] && git cat-file -e "$REV^{commit}" || exit 1
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
git archive "$REV" -- . ':!apps/ios' ':!docs' ':!.github' ':!.claude' ':!.agents' ':!reports' |
  tar -xf - -C "$stage"
(
  cd "$stage"
  for arg in NEXT_PUBLIC_VERSION IMAGE_SOURCE IMAGE_REVISION; do
    grep -qx "ARG $arg" Dockerfile.dev || { echo "Review changed Dockerfile.dev"; exit 1; }
  done
  sed -e "s/^ARG NEXT_PUBLIC_VERSION$/ARG NEXT_PUBLIC_VERSION=$BRANCH/" \
      -e "s|^ARG IMAGE_SOURCE$|ARG IMAGE_SOURCE=$repo|" \
      -e "s/^ARG IMAGE_REVISION$/ARG IMAGE_REVISION=$REV/" Dockerfile.dev > Dockerfile
  # Railway's Config as Code (railway.toml/json) stops working on
  # 2027-01-01; a root Dockerfile is picked up without it.
  rm -f railway.toml railway.json
  test -s .npmrc && test -s pnpm-lock.yaml && test -s Dockerfile || exit 1
)
echo "Post0 $BRANCH $REV -> $environment"
if [[ ${DRY_RUN:-0} == 1 ]]; then exit 0; fi
tip=$(git ls-remote --exit-code "$repo.git" "refs/heads/$BRANCH" | cut -f1)
[[ "$tip" == "$REV" ]] || { echo 'Branch moved. Recheck the release.' >&2; exit 1; }
(
  cd "$stage"
  railway up --project 044b059d-0e84-4325-8e59-ad862d38dac2 \
    --service 2d5bc7f0-05c2-4fb2-8257-7b750534db7a --environment "$environment" \
    --detach --no-gitignore --message "Post0 $BRANCH $REV via Dockerfile.dev"
)
```

If Railway CLI cannot persist an OAuth refresh and returns 401, first check for an accepted upload. Retry the CLI step with a private temporary HOME outside the upload directory. Use umask 077, copy only the signed-in user's Railway CLI config into its .railway directory, scope HOME to the Railway command, and clean up the temporary directory on exit. Never print or commit credentials. If access is still denied, report the authentication blocker.

## Verify before reporting success

- Follow the exact deployment ID through build and startup. Capture the immutable image digest. A detached upload only acknowledges receipt.
- Require Railway SUCCESS (active deployment), successful app startup and successful Prisma boot migration or no pending migrations. Check the matching site returns HTTP 200 and verify release identity by commit, digest or a read-only behavior specific to this change. Avoid account mutations.
- On failure, inspect logs and confirm whether the prior healthy deployment still serves traffic. Check schema compatibility before any rollback. Avoid another source upload while the first is active.
- Report branch, SHA, deployment link, live checks, skipped checks and remaining GitHub blocker. A direct upload leaves GHCR tags unchanged. Verify freshness before a later image redeploy.
