# Railway deployment from private GHCR

Post0 runs on Railway from a private image stored in GitHub Container Registry
(GHCR). The GitHub repository and container package remain private; Railway is
given read-only access to pull the image.

## Deployment flow

1. A push to `main` with changes outside iOS, docs, Markdown and `.claude` starts `.github/workflows/build-containers.yml`.
2. GitHub Actions builds the `amd64` image from the private
   `KittichoteKamalapirat/post0` repository and publishes it as
   `ghcr.io/kittichotekamalapirat/post0:latest` (plus a short-SHA tag).
3. When `RAILWAY_TOKEN` is valid, the workflow's `redeploy-railway` job asks
   Railway to redeploy the Post0 service.
4. Railway authenticates to GHCR with its saved registry credential and pulls
   the new private image.

Do not point the Railway source at any other image. Earlier image locations
under `ghcr.io/opunsosu/` and older names under `ghcr.io/kittichotekamalapirat/`
are stale and will deploy old application code.

## Build minutes

The web image excludes `apps/ios` and documentation. Tag releases and manual
builds remain available. Docker adds the branch version and revision after
compilation to keep dependency layers reusable. If a future frontend change
reads `NEXT_PUBLIC_VERSION` at compile time, move that value before the app
build, keeping it after dependency installation.

Only a merged PR to `develop` with a successful Build run and a matching
Git tree can skip lint and Jest on push. The seven-day artifact records only
the tree ID. Missing evidence falls back to running the checks. Direct pushes
and production pushes keep their checks. Database validation runs separately
for Prisma schema, migration and migration workflow changes.

## Current configuration

### GitHub Actions

The repository uses these Actions settings:

- Secret `RAILWAY_TOKEN`: a Railway project token scoped to the production
  project and environment.
- Variable `RAILWAY_SERVICE_NAME`: the Railway service name used by
  `railway redeploy`.
- No publishing secret is needed. The workflow pushes with `github.token`
  (`packages: write`). The redeploy job is skipped with a notice when
  `RAILWAY_TOKEN` or `RAILWAY_SERVICE_NAME` is absent.

Never commit any of these values to the repository or paste them into an issue,
pull request, build log, or runbook.

As of November 8, 2026, the new repository has no `RAILWAY_TOKEN` or
`RAILWAY_SERVICE_NAME`. Until they are added, wait for the image build to
finish and use Railway's **Redeploy source image** action.

### Railway

Open the production Post0 service, then go to **Settings → Source**.

- Source image: `ghcr.io/kittichotekamalapirat/post0:latest`
- Registry credentials: a GitHub personal access token (classic) with only the
  `read:packages` scope

A classic `read:packages` token is read-only, but it can read private packages
accessible to the `KittichoteKamalapirat` account. It is not limited to one package. GitHub
or Railway can still invalidate the token, so a failed registry pull can require
rotation.

## Configure or rotate the registry credential

Perform these steps while signed in to the `KittichoteKamalapirat` GitHub account:

1. Open **GitHub Settings → Developer settings → Personal access tokens →
   Tokens (classic)**.
2. Generate a token with the `read:packages` scope only. Match the expiration to
   the current owner-approved credential policy.
3. In Railway, open **Post0 → Settings → Source → Registry Credentials**.
4. Add or replace the value in **GitHub Access Token**, then save it.
5. Apply the staged Railway changes and deploy.
6. Wait until the new `ghcr.io/kittichotekamalapirat/post0:latest` deployment is marked
   **Active** and **Deployment successful**.
7. After the new credential is proven to work, revoke the old GitHub token.

Rotate the token if GitHub or Railway invalidates it, if its access changes, or
if it is exposed. Update this runbook when the credential name or expiration
policy changes.

## Verification

Check the Railway deployment history first. The newest active deployment must
reference `ghcr.io/kittichotekamalapirat/post0:latest`. This proves deployment health,
not release identity, because `latest` is mutable.

Verify release identity with an immutable image digest, a commit identifier, or
behavior introduced by the intended release. Do not use a static footer or
another unchanged page element as release evidence.

Then verify public-site health independently of the dashboard:

```bash
curl -fL -sS -H 'Cache-Control: no-cache' \
  "https://post0.ai/?deployment-check=$(date +%s)" | \
  rg 'Post0 is operated by กิตติโชติ กมลาภิรัตน์ \(Kittichote Kamalapirat\), Thailand\.'
```

The expected text is:

```text
Post0 is operated by กิตติโชติ กมลาภิรัตน์ (Kittichote Kamalapirat), Thailand.
```

## Troubleshooting

### Railway cannot connect to the registry

Typical Railway error:

```text
We were unable to connect to the registry for this image. If you are using a
private image, please make sure your credentials are valid.
```

Check, in order:

1. The source image is `ghcr.io/kittichotekamalapirat/post0:latest`.
2. Registry Credentials contains a valid GitHub token.
3. The token has `read:packages`.
4. The token owner can access the private `kittichotekamalapirat/post0` package.
5. The GitHub Actions container build completed and published the manifest.

Railway keeps the last successful deployment online when a replacement cannot
pull its image. This prevents an outage but makes `post0.ai` appear unchanged.

### GitHub succeeds but the website is stale

Confirm both the **Build Containers** workflow and Railway deployment succeeded.
A successful GitHub build only proves that the image was published; it does not
prove Railway pulled and activated it. Finally, bypass browser or CDN caching
with the verification command above.
