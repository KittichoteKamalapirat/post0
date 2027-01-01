# Authentication: how Post0 differs from upstream

Read this before changing sign-in, tokens or OAuth, and before syncing with upstream. Post0 changed how authentication works, so upstream code about users and sign-in often can't be copied as it is.

## Sign-in identities

| | Upstream | Post0 |
| --- | --- | --- |
| Where a sign-in method is stored | `User.providerName` + `User.providerId` (one per user) | `AuthIdentity` rows (`provider`, `namespace`, `subject`), many per user |
| Sign-in methods per user | One | Several: email, Google, Apple, GitHub, Farcaster, wallet, iOS native sign-in |
| Matching an existing account | By provider id | `AuthIdentityService.resolve()`, which decides from the email evidence a provider gives (verified, relay or not) |
| Guest accounts | None | `User.post0Guest`; a guest is claimed into a real account on sign-up |

`User` in Post0 has **no `providerName` or `providerId` column**. Do not add them back, and do not use `getUserByProvider`.

Main code:

- `libraries/nestjs-libraries/src/database/prisma/auth-identities/`: `external-identity.ts` defines the types and how email evidence is built; `auth-identity.service.ts` holds the resolver (`authenticated`, `linked`, `created`, `registrationRequired`, `proofRequired`).
- `apps/backend/src/services/auth/auth.service.ts`: web, local and native routes, all through the resolver.
- `apps/backend/src/services/auth/native-auth-verifier.service.ts`: iOS Apple and Google tokens.
- Each auth provider's `getUser()` returns a `ProviderIdentity` (`namespace`, `subject`, `email` evidence), not upstream's `{ id, email }`.

## Tokens signed with JWT_SECRET

Session tokens, team invites, password resets and some internal tokens are all signed with the same secret. The endpoints that accept internal tokens (`enterprise.controller.ts`, `public.controller.ts` billing) must reject a login token. A login token is the user row itself (plus `post0Native` for the app). Upstream detects it by `providerName`. Post0 detects it by `activated` as well, because Post0 users have no `providerName`. Any new endpoint that verifies a JWT needs the same check.

`JWT_SECRET` also encrypts values stored in the database, so never change it alone. Follow `docs/operations/rotate-jwt-secret.md`.

## OAuth for MCP clients

Post0 has its own OAuth design (PR #2), which replaced upstream's:

- Every client uses PKCE (S256) and an exact redirect URI. Codes can be used once.
- Tokens are tied to one resource: `/mcp-oauth-chatgpt` (the ChatGPT app), `/mcp-oauth-dynamic` (the public MCP URL, with dynamic client registration) or `/mcp-launchcoco` (the launch site's own tools, on the address in `POST0_LAUNCHPAD_URL`; its `/authorize` names the resource and goes on to Post0's consent screen). A token only works on the resource it was issued for (`libraries/nestjs-libraries/src/chat/mcp.resources.ts`, `start.mcp.ts`).
- The backend lives at `https://post0.ai/api`, so resource URLs keep the `/api` path (`mcpResourceUrl`). Upstream builds them from the domain root, which is wrong for Post0.
- Upstream's self-hosted relay, HubSpot install and `/oauth/userinfo` are not used. Their helpers stay in `oauth.service.ts` only so shared code compiles.

## When syncing with upstream

1. Search the upstream changes for `providerName`, `providerId` and `getUserByProvider`. Rewrite each use against `AuthIdentity`, or drop it.
2. New upstream auth providers must return a `ProviderIdentity`.
3. Keep Post0's versions of the OAuth service, controller and DTOs. Port only upstream security fixes, and check them against the rules above.
4. Run the auth and OAuth specs: `auth.service.*.spec.ts`, `auth.controller.*.spec.ts`, `oauth.service.spec.ts`, `oauth.controller.spec.ts`.
