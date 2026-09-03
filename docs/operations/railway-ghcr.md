# Railway deployment from private GHCR

Post0 runs on Railway from a private image stored in GitHub Container Registry
(GHCR). The GitHub repository and container package remain private; Railway is
given read-only access to pull the image.

## Deployment flow

1. A push to `main` starts `.github/workflows/build-containers.yml`.
2. GitHub Actions builds the `amd64` and `arm64` images and publishes the
   multi-architecture manifest as `ghcr.io/opunsosu/postiz-app:latest`.
3. The workflow's `redeploy-railway` job asks Railway to redeploy the Postiz
   service.
4. Railway authenticates to GHCR with its saved registry credential and pulls
   the new private image.

Do not change the Railway source back to
`ghcr.io/kittichotekamalapirat/postiz-app:latest`. That is the previous image
location and will deploy stale application code.

## Current configuration

### GitHub Actions

The repository uses these Actions settings:

- Secret `RAILWAY_TOKEN`: a Railway project token scoped to the production
  project and environment.
- Variable `RAILWAY_SERVICE_NAME`: the Railway service name used by
  `railway redeploy`.
- Secret `GHCR_TOKEN`: optional. The workflow falls back to `github.token` for
  publishing when this secret is absent.

Never commit any of these values to the repository or paste them into an issue,
pull request, build log, or runbook.

### Railway

Open the production Postiz service, then go to **Settings → Source**.

- Source image: `ghcr.io/opunsosu/postiz-app:latest`
- Registry credentials: a GitHub personal access token (classic) with only the
  `read:packages` scope

The current registry token is named `Railway Post0 read-only` and expires on
**December 2, 2026**. A classic `read:packages` token is read-only, but it can
read private packages accessible to the `opunsosu` account; it is not limited
to one package.

## Configure or rotate the registry credential

Perform these steps while signed in to the `opunsosu` GitHub account:

1. Open **GitHub Settings → Developer settings → Personal access tokens →
   Tokens (classic)**.
2. Generate a token with the `read:packages` scope only. Use an expiration date
   and record the rotation deadline in the team's operational calendar.
3. In Railway, open **Postiz → Settings → Source → Registry Credentials**.
4. Add or replace the value in **GitHub Access Token**, then save it.
5. Apply the staged Railway changes and deploy.
6. Wait until the new `ghcr.io/opunsosu/postiz-app:latest` deployment is marked
   **Active** and **Deployment successful**.
7. After the new credential is proven to work, revoke the old GitHub token.

Rotate the current token before December 2, 2026. Avoid choosing a token without
an expiration date.

## Verification

Check the Railway deployment history first. The newest active deployment must
reference `ghcr.io/opunsosu/postiz-app:latest`.

Then verify the public site independently of the dashboard:

```bash
curl -L -sS -H 'Cache-Control: no-cache' \
  "https://post0.ai/?deployment-check=$(date +%s)" | \
  rg 'Post0 is operated by Kittichote Kamalapirat, Thailand\.'
```

The expected text is:

```text
Post0 is operated by Kittichote Kamalapirat, Thailand.
```

## Troubleshooting

### Railway cannot connect to the registry

Typical Railway error:

```text
We were unable to connect to the registry for this image. If you are using a
private image, please make sure your credentials are valid.
```

Check, in order:

1. The source image uses the `opunsosu` owner and the `latest` tag.
2. Registry Credentials contains a non-expired GitHub token.
3. The token has `read:packages`.
4. The token owner can access the private `opunsosu/postiz-app` package.
5. The GitHub Actions container build completed and published the manifest.

Railway keeps the last successful deployment online when a replacement cannot
pull its image. This prevents an outage but makes `post0.ai` appear unchanged.

### GitHub succeeds but the website is stale

Confirm both the **Build Containers** workflow and Railway deployment succeeded.
A successful GitHub build only proves that the image was published; it does not
prove Railway pulled and activated it. Finally, bypass browser or CDN caching
with the verification command above.
