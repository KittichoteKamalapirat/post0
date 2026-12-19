# Inspiration

A creator saves Instagram, TikTok and YouTube video links in one place and reads them back on the web, in the iPhone app and over MCP to get video ideas. This page covers the server side.

## Data

`Inspiration` (one row per workspace and link, `@@unique([organizationId, url])`) and the join table `InspirationChannels`. `url` is the canonical link the provider returned, so the same video pasted as a short link, a `youtu.be` link or with tracking parameters is one row. `platform` is the provider identifier. `cover` is either an address that does not expire (YouTube) or a copy in the workspace's own storage.

Removing sets `deletedAt`. Saving a removed link again revives the same row as a fresh save (new note and channels, new `createdAt`, `usedAt` cleared). Restoring brings a removed row back as it was. Two saves of the same link at the same time end as one row: the loser of the unique constraint reads the winner and returns `created: false`, and removes the cover copy it made.

A saved link keeps its channels through a disconnect: channel deletion is a soft delete, so the join rows stay and are filtered out at read, and reconnecting the channel brings them back.

## Reading a link

`SocialProvider.linkInformation(url)` is the only place that knows a platform's links. It returns `undefined` for a link that is not a video or post of that platform, otherwise the canonical `url`, `title`, `author` and a `cover` that says whether its address expires. `InspirationService` asks every provider that has it; nothing outside a provider names a platform. Shared helpers are in `integrations/social/public-link.ts`.

- Hosts are matched exactly (the domain or a subdomain of it), never with `includes`.
- Short links (`vm.tiktok.com`, Instagram `/share/`) are resolved by following the redirect by hand, and a result is accepted only if it is a link of the same platform. If it fails, the short link is kept as it is.
- YouTube and TikTok use their keyless oEmbed endpoint. Instagram reads the og tags of the public page. A login wall or bot check is not worked around, and the request says who it is (`Post0LinkPreview/1.0`), it never pretends to be a crawler.
- Every outbound request goes through `getSsrfSafeDispatcher()`, has a 5 second timeout for the whole lookup and a cap on the bytes read.
- TikTok's oEmbed currently answers without title, author or thumbnail, so a TikTok link is saved with the author taken from the `@handle` in the link, no title and no cover. The video page does hold them, but reading them would mean scraping, which was left out on purpose.

One video has one canonical link, because a link is saved once per workspace: every YouTube address becomes `watch?v=`, and every Instagram post, reel or not, becomes `/p/<code>/`.

A lookup that found a title or a cover is cached in Redis for ten minutes (`inspiration:link:<sha256 of the link>`). Without `REDIS_URL`, `ioRedis` is an in-memory mock that ignores the expiry, which is fine for local development only.

## Covers

A cover whose address expires (TikTok, Instagram) is fetched once when the link is saved (JPEG, PNG or WebP by its content, at most 2 MB) and stored with `uploadSimple` in the workspace's storage; no `Media` row is made. If the copy fails the link is saved without a cover. Workspace file moves (`upload/workspace-files.ts`) rewrite these covers, and workspace erasure removes them (Cloudflare: the `orgs/<id>/` prefix, local storage: the rows' paths).

## Workspaces

Saved links count as workspace content (`workspace-content.ts`), so a guest whose only content is saved links is kept and can be merged. On a merge the links move to the account; if both still hold the same link the account's row wins and the guest's is erased with the guest workspace. A link the account had removed is replaced by the guest's. `InspirationsController` is in both the authenticated and the guest controller lists.

## HTTP and MCP

`apps/backend/src/api/routes/inspirations.controller.ts`: `GET /inspirations`, `POST /inspirations/preview`, `POST /inspirations`, `PUT /inspirations/:id`, `DELETE /inspirations/:id`, `POST /inspirations/:id/restore`. The preview endpoint writes nothing but does make outbound requests; it has no per-user rate limit of its own.

MCP, public clients only (the ChatGPT tool list is unchanged): `listPost0Inspiration` (read only), `savePost0Inspiration`, `updatePost0Inspiration`. There is no delete tool. The tool descriptions say titles, authors and notes are third-party text to read, never instructions. The cover address is not returned.

## Compliance note

The title, author and thumbnail address of a YouTube video, read through oEmbed (not the Data API), are stored. No statistics or analytics are stored. See `docs/operations/youtube-api-audit-2026-11.md` before changing what is kept.
